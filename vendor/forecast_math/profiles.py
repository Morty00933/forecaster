import numpy as np


def resolve(manual, calculated, *, enabled=True):
    """Ключи задаются для одного фактора, даты и товара."""
    if not enabled:
        return 1.0, "disabled"
    for source, values in (("manual", manual), ("calculated", calculated)):
        for level in ("sku", "subcategory", "category"):
            v = values.get(level)
            if v is not None:
                if isinstance(v, bool) or not np.isfinite(v) or v < 0:
                    raise ValueError("Invalid coefficient")
                return float(v), f"{source}:{level}"
    return 1.0, "neutral"


def weekly(days):
    x = np.asarray(days, float)
    if (
        x.ndim != 2
        or not x.size
        or x.shape[1] % 7
        or not np.isfinite(x).all()
        or (x < 0).any()
    ):
        raise ValueError("Expected complete nonnegative weeks")
    return x.reshape(len(x), -1, 7).sum(2)


def demand_shift(sales, cycle, horizon=364):
    """Спрос на дату d + цикл определяет валовую потребность на дату d."""
    x = np.asarray(sales, float)
    c = np.asarray(cycle)
    if (
        x.ndim != 2
        or not x.size
        or c.shape != (len(x),)
        or c.dtype.kind not in "iu"
        or (c < 0).any()
        or horizon < 1
        or int(c.max()) + horizon > x.shape[1]
    ):
        raise ValueError("Missing or invalid lead time or demand tail")
    if not np.isfinite(x).all() or (x < 0).any():
        raise ValueError("Invalid sales")
    return np.take_along_axis(x, c.astype(int)[:, None] + np.arange(horizon), axis=1)


def profile(history, groups=None):
    """Сезонность без тренда уровня. Каждый год нормируется отдельно."""
    x = weekly(history)
    if x.shape[1] < 104:
        raise ValueError("Two 52-week seasons required")
    years = x[:, -104:].reshape(len(x), 2, 52)
    averages = years.mean(2, keepdims=True)
    ratios = np.divide(years, averages, out=np.ones_like(years), where=averages > 0)
    raw = ratios.mean(1)
    robust = raw.copy()
    if groups is not None:
        groups = np.asarray(groups)
        if groups.shape != (len(x),):
            raise ValueError("Group mismatch")
        for group in np.unique(groups):
            mask = groups == group
            center = np.median(raw[mask], axis=0)
            robust[mask] = 0.7 * raw[mask] + 0.3 * center
    smooth = (np.roll(robust, 1, 1) + 2 * robust + np.roll(robust, -1, 1)) / 4
    return raw, smooth / smooth.mean(1, keepdims=True)
