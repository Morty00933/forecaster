"""Дополнительные модели для пакетного расчёта на CPU."""

from tempfile import TemporaryDirectory

import numpy as np

from .direct import _panel


def extended(history, method, *, steps=100, checkpoint="amazon/chronos-bolt-tiny"):
    x = _panel(history)
    if x.shape[1] < 104:
        raise ValueError("At least 104 complete weeks required")
    if method == "AutoGluon" and x.shape[1] < 105:
        raise ValueError("AutoGluon validation requires at least 105 weeks")
    if method not in ("NHITS", "AutoGluon", "Chronos"):
        raise ValueError("Unknown estimator")
    if method == "Chronos":
        import torch
        from chronos import BaseChronosPipeline

        model = BaseChronosPipeline.from_pretrained(
            checkpoint, device_map="cpu", torch_dtype=torch.float32
        )
        q, _ = model.predict_quantiles(
            torch.tensor(x, dtype=torch.float32),
            prediction_length=52,
            quantile_levels=[0.5],
        )
        values = q[:, :, 0].cpu().numpy()
    else:
        import pandas as pd

        keys = [f"sku-{j:05}" for j in range(len(x))]
        dates = pd.date_range("2020-01-06", periods=x.shape[1] + 52, freq="W-MON")
        frame = pd.DataFrame(
            {
                "unique_id": np.repeat(keys, x.shape[1]),
                "ds": np.tile(dates[:-52], len(x)),
                "y": x.ravel(),
            }
        )
        if method == "NHITS":
            from neuralforecast import NeuralForecast
            from neuralforecast.models import NHITS

            model = NHITS(
                h=52,
                input_size=52,
                max_steps=steps,
                random_seed=17,
                scaler_type="standard",
                mlp_units=[[64, 64]] * 3,
                accelerator="cpu",
                enable_checkpointing=False,
                logger=False,
                enable_progress_bar=False,
            )
            engine = NeuralForecast(models=[model], freq="W-MON")
            engine.fit(df=frame)
            result = engine.predict()
            if "unique_id" not in result.columns:
                result = result.reset_index()
            out = result.pivot(index="unique_id", columns="ds", values="NHITS")
        else:
            from autogluon.timeseries import TimeSeriesDataFrame, TimeSeriesPredictor

            train = TimeSeriesDataFrame.from_data_frame(
                frame, id_column="unique_id", timestamp_column="ds"
            )
            with TemporaryDirectory() as folder:
                engine = TimeSeriesPredictor(
                    path=folder + "/predictor",
                    prediction_length=52,
                    target="y",
                    freq="W-MON",
                    eval_metric="WAPE",
                    verbosity=0,
                )
                engine.fit(
                    train,
                    hyperparameters={
                        "SeasonalNaive": {"seasonal_period": 52},
                        "Theta": {"n_jobs": 1},
                        "DirectTabular": {"max_num_samples": 50000},
                    },
                    random_seed=17,
                )
                if len(engine.model_names()) < 2:
                    raise RuntimeError("Insufficient AutoGluon candidates")
                out = engine.predict(train)["mean"].unstack()
        values = out.loc[keys, dates[-52:]].to_numpy()
    if values.shape != (len(x), 52) or not np.isfinite(values).all():
        raise ValueError("Incomplete forecast")
    return np.maximum(0, values)
