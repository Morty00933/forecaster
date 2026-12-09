from datetime import date, timedelta

import numpy as np


def grid(items, first, rows):
    """Заполнить сетку тройками (код, понедельник, объём). Пропуски остаются NaN."""
    keys = {v: i for i, v in enumerate(items)}
    if (
        not keys
        or len(keys) != len(items)
        or first.weekday() != 0
        or type(first) != date
    ):
        raise ValueError("Expected unique IDs and a Monday")
    weeks = {first + timedelta(weeks=j): j for j in range(52)}
    panel = np.full((len(items), 52), np.nan)
    seen = set()
    for item, day, value in rows:
        if item not in keys or day not in weeks or (item, day) in seen:
            raise ValueError("Duplicate or unexpected key")
        seen.add((item, day))
        if value is not None:
            v = float(value)
            if not np.isfinite(v) or v < 0:
                raise ValueError("Invalid value")
            panel[keys[item], weeks[day]] = v
    return panel


def _pairs(actual, prediction):
    y = np.asarray(actual, float)
    p = np.asarray(prediction, float)
    if y.ndim != 2 or not y.size or y.shape != p.shape:
        raise ValueError("Grid mismatch")
    if not np.isfinite(y).all() or (y < 0).any():
        raise ValueError("Incomplete or invalid actuals")
    if np.isinf(p).any() or (p < 0).any():
        raise ValueError("Negative or infinite forecast")
    return y, p


def evaluate(actual, prediction):
    y, p = _pairs(actual, prediction)
    coverage = float(np.isfinite(p).mean())
    clean = np.nan_to_num(p)
    diff = clean - y
    err = np.abs(diff)
    total = float(y.sum())
    peak = y == y.max(axis=1, keepdims=True)
    peak_total = float(y[peak].sum())
    wape = float(err.sum() / total) if total else None
    bias = float(diff.sum() / total) if total else None
    fa = max(0.0, 1 - wape) if total else None
    return {
        "fa": fa,
        "wape": wape,
        "bias": bias,
        "mae": float(err.mean()),
        "coverage": coverage,
        "excess": float(clean[y == 0].sum()),
        "rows": y.size,
        "peak_error": float(err[peak].sum() / peak_total) if peak_total else None,
        "passed": bool(total and coverage == 1 and fa >= 0.9 and abs(bias) <= 0.05),
    }


def breakdown(actual, prediction):
    y, p = _pairs(actual, prediction)
    if y.shape[1] != 52:
        raise ValueError("Expected 52 weeks")
    return [evaluate(y[:, j : j + 13], p[:, j : j + 13]) for j in range(0, 52, 13)]


def compare(actual, prediction, baseline, *, seed=42):
    """Парный блочный bootstrap. Один набор недель для всех товаров и моделей."""
    y, p = _pairs(actual, prediction)
    _, b = _pairs(y, baseline)
    if y.shape[1] != 52 or not np.isfinite(p).all() or not np.isfinite(b).all():
        raise ValueError("Complete 52-week panels required")
    if not y.sum():
        return None
    starts = np.random.default_rng(seed).integers(0, 49, (2000, 13, 1))
    idx = (starts + np.arange(4)).reshape(2000, 52)
    total = y.sum(0)[idx].sum(1)
    valid = total > 0
    if not valid.any():
        return None

    def fa(v):
        err = np.abs(v - y).sum(0)[idx].sum(1)
        return np.maximum(0, 1 - err[valid] / total[valid])

    lo, hi = np.quantile(fa(p) - fa(b), [0.025, 0.975])
    return {
        "delta": evaluate(y, p)["fa"] - evaluate(y, b)["fa"],
        "low": float(lo),
        "high": float(hi),
        "valid": int(valid.sum()),
    }
