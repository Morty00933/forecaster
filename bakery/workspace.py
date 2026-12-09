"""Дневные ряды для сравнения и планирования в учебном интерфейсе."""

from datetime import UTC, datetime, timedelta

import numpy as np

from .market import CUT, START, series, stamps, top, yearly


def split_weeks(weekly, weights):
    """Распределение с точным сохранением целых недельных сумм."""
    shares = weights / weights.sum(1, keepdims=True)
    borders = np.cumsum(shares, axis=1)
    borders[:, -1] = 1
    cumulative = np.rint(weekly[:, :, None] * borders[:, None, :]).astype(int)
    return np.diff(cumulative, axis=2, prepend=0).reshape(len(weekly), 364)


def forecast(history, promo):
    if history.shape[1] < 728 or promo.shape != (len(history), 364):
        raise ValueError("Нужны два полных сезона и годовой календарь")
    weights = history[:, -84:].reshape(len(history), 12, 7).mean(1) + 1
    seasonal = split_weeks(np.rint(yearly(history)), weights)
    base = np.median(history[:, -56:].reshape(len(history), 8, 7), axis=1)
    # Регрессия с индикаторами дня недели и известным календарём акций.
    days = np.arange(-364, 0)
    design = np.eye(7)[days % 7]
    observed = (
        np.arange(history.shape[1] - 364, history.shape[1])
        + np.arange(len(history))[:, None] * 5
    ) % 37 < 5
    x = np.broadcast_to(design, (len(history), 364, 7))
    x = np.concatenate([x, observed[:, :, None]], axis=2)
    gram = x.transpose(0, 2, 1) @ x
    rhs = x.transpose(0, 2, 1) @ history[:, -364:, None]
    coefficients = np.linalg.solve(gram + np.eye(8) * 0.1, rhs)[..., 0]
    normal = np.tile(coefficients[:, :7], (1, 52))
    uplift = promo * coefficients[:, 7:]
    recent = history[:, -28:].reshape(len(history), 4, 7).mean(1)
    smooth = np.average(
        history[:, -84:].reshape(len(history), 12, 7),
        axis=1,
        weights=0.8 ** np.arange(11, -1, -1),
    )
    adjusted = np.maximum(0, np.rint(normal + uplift)).astype(int)
    return {
        "average": np.tile(np.rint(recent).astype(int), (1, 52)),
        "smooth": np.tile(np.rint(smooth).astype(int), (1, 52)),
        "blend": np.rint((seasonal + adjusted) / 2).astype(int),
        "season": seasonal,
        "promo": adjusted,
        "previous": history[:, -364:],
        "median": np.tile(np.rint(base).astype(int), (1, 52)),
        "regular": np.rint(normal).astype(int),
    }


def observations(actual, offset):
    # Дневной генератор не зависит от того, на какой дате закрыт отчёт.
    noise = np.array(
        [
            np.random.default_rng(413 + offset + i).poisson(1.15, len(actual))
            for i in range(actual.shape[1])
        ]
    ).T
    ship = np.maximum(0, actual - noise)
    sales = np.maximum(0, np.rint(ship * 0.94 + np.roll(noise, 1, axis=0) - 1)).astype(
        int
    )
    return {"actual": actual, "ship": ship, "sales": sales, "short": actual - ship}


def history_panel(studio, length):
    data = np.column_stack([studio.past, studio.actual])
    if length > data.shape[1]:
        extra = []
        for start_day in range(data.shape[1], length, 364):
            extra.append(series(364, start_day)[0])
        data = np.column_stack([data, *extra])
    return data[:, :length]


def build_workspace(studio, today=None):
    today = today or datetime.now(UTC).date()
    monday = today - timedelta(days=today.weekday())
    offset = (monday - START).days
    # Годовая проверка остаётся фиксированной, оперативный план движется по календарю.
    out = {"today": today.isoformat()}
    data = history_panel(studio, offset + 7)
    for name, cutoff in (("past", CUT), ("future", offset)):
        current = name == "future"
        hist = data[:, :cutoff] if current else studio.past
        promo = (
            np.arange(cutoff, cutoff + 364) + 5 * np.arange(len(hist))[:, None]
        ) % 37 < 5
        rows = forecast(hist, promo)
        if current:
            # Предыдущая неделя рассчитана на собственном срезе.
            previous = forecast(
                hist[:, :-7],
                (
                    np.arange(cutoff - 7, cutoff + 357)
                    + 5 * np.arange(len(hist))[:, None]
                )
                % 37
                < 5,
            )
            rows = {
                k: np.column_stack((previous[k][:, :7], v)) for k, v in rows.items()
            }
            start = cutoff - 7
            actual = data[:, start : cutoff + today.weekday()]
        else:
            start = cutoff
            actual = studio.actual
        rows.update(observations(actual, start))
        for key, values in observations(rows["previous"], start - 364).items():
            if key in ("ship", "sales"):
                rows[key + "Last"] = values
        out[name] = {
            "dates": stamps(start, 371 if current else 364, 1),
            "leaders": top(hist).tolist(),
            "data": {k: x.tolist() for k, x in rows.items()},
        }
    return out
