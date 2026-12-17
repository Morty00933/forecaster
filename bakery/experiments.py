"""Вклады деревьев и четыре независимых среза с ежеквартальным переобучением."""

from functools import lru_cache

import numpy as np

from vendor.forecast_math import weekly

from .lab import _fact, _lock, _run
from .market import CUT, START, stamps
from .workspace import history_panel, observations


@lru_cache(maxsize=2)
def rolling(studio, target):
    """Факт открывается только после всех прогнозов для четырёх срезов."""
    out = []
    for q in range(4):
        offset = CUT + 91 * q
        if not q:
            result, info, _, _ = _run(studio, offset, target)
        else:
            result, info, _, _ = _run(studio, offset, target, False)
        rows, _, baseline, _, _ = result
        predictions = np.stack([r[2][:, :13] for r in rows] + [baseline[:, :13]])
        hist = history_panel(studio, offset)[:, -182:]
        if target == "sales":
            hist = observations(hist, offset - 182)["sales"]
        training = weekly(hist)
        volume = training.reshape(len(hist), 2, 13).sum(axis=2)
        out.append((predictions, volume, info["ms"], training))
    return out, _fact(studio, target)


def experiment(studio, today, target, when, index):
    if (
        target not in ("orders", "sales")
        or when not in ("past", "future")
        or not 0 <= index < len(studio.items)
    ):
        raise ValueError("Invalid experiment")
    cutoff = CUT if when == "past" else (today - START).days - today.weekday()
    with _lock:
        contributions = _run(studio, cutoff, target)[3]
        rows = {}
        if when == "past":
            folds, actual = rolling(studio, target)
            rows = {
                "folds": [m[:, index, :].tolist() for m, _, _, _ in folds],
                "volume": [v[index].tolist() for _, v, _, _ in folds],
                "training": [h[index].tolist() for _, _, _, h in folds],
                "actual": actual[index].tolist(),
                "matrixBytes": folds[0][0].nbytes,
                "ms": [times for _, _, times, _ in folds],
            }
        return {
            **rows,
            "id": index,
            "target": target,
            "start": stamps(cutoff, 1, 1)[0],
            "shap": {name: m[index].tolist() for name, m in contributions.items()},
        }
