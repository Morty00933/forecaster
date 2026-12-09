import numpy as np
from lightgbm import Dataset, train


def _panel(x):
    a = np.asarray(x, float)
    if a.ndim != 2 or not a.size or not np.isfinite(a).all() or (a < 0).any():
        raise ValueError("Expected finite nonnegative weekly values")
    return a


def design(history, horizon, start=0):
    """Все лаги заканчиваются на срезе. start — смещение первой недели в цикле."""
    x = _panel(history)
    if x.shape[1] < 26 or not 1 <= horizon <= 52:
        raise ValueError("Invalid history or horizon")
    scale = np.maximum(1, x[:, -26:].mean(1))
    steps = np.arange(horizon)
    angle = 2 * np.pi * (start + x.shape[1] + steps) / 52
    features = [x[:, -lag] / scale for lag in (1, 2, 3, 4, 13, 26)]
    features.extend(
        [
            x[:, -4:].mean(1) / scale,
            x[:, -13:].mean(1) / scale,
            (x[:, -13:] > 0).mean(1),
            np.log1p(scale),
        ]
    )
    z = np.repeat(np.column_stack(features), horizon, axis=0)
    calendar = np.column_stack(
        (
            (steps + 1) / 52,
            np.cos(angle),
            np.sin(angle),
            np.cos(2 * angle),
            np.sin(2 * angle),
        )
    )
    return np.column_stack((z, np.tile(calendar, (len(x), 1)))), scale[:, None]


def _samples(x, horizon, start):
    features = []
    labels = []
    # В каждом окне целевые недели целиком принадлежат обучающей истории.
    for cut in range(26, x.shape[1] - 3, 13):
        length = min(52, x.shape[1] - cut)
        a, s = design(x[:, :cut], length, start)
        features.append(a)
        labels.append((x[:, cut : cut + length] / s).ravel())
    a = np.vstack(features)
    y = np.concatenate(labels)
    query, level = design(x, horizon, start)
    return a, y, query, level


def _direct(x, horizon, start):
    a, y, query, level = _samples(x, horizon, start)
    # Общая регрессия со свободным членом и L2-регуляризацией.
    linear = np.column_stack((a, np.ones(len(a))))
    beta = np.linalg.solve(linear.T @ linear + np.eye(linear.shape[1]), linear.T @ y)
    ridge = (query @ beta[:-1] + beta[-1]).reshape(len(x), horizon)
    model = train(
        {
            "objective": "regression_l1",
            "num_leaves": 15,
            "min_data_in_leaf": 15,
            "learning_rate": 0.09,
            "verbosity": -1,
            "seed": 17,
            "num_threads": 2,
            "deterministic": True,
            "force_col_wise": True,
        },
        Dataset(a, label=y),
        num_boost_round=55,
    )
    trees = model.predict(query, num_threads=2).reshape(len(x), horizon)
    return np.maximum(0, ridge * level), np.maximum(0, trees * level)


def fit_weight(actual, math, ml):
    """Вес ML по абсолютной ошибке на отдельном проверочном окне."""
    y, a, b = map(_panel, (actual, math, ml))
    if not y.shape == a.shape == b.shape:
        raise ValueError("Shape mismatch")
    return float(
        min(
            np.linspace(0, 1, 21), key=lambda w: np.abs(y - ((1 - w) * a + w * b)).sum()
        )
    )


def allocate(total, weights, allowed):
    """Распределение прогноза группы с запретом для выведенных товаров."""
    weights = _panel(weights)
    total = np.asarray(total, float)
    allowed = np.asarray(allowed)
    if (
        allowed.shape != (len(weights),)
        or allowed.dtype.kind != "b"
        or total.shape != (weights.shape[1],)
        or not np.isfinite(total).all()
        or (total < 0).any()
    ):
        raise ValueError("Invalid allocation")
    w = weights * allowed[:, None]
    denom = w.sum(0)
    if ((denom == 0) & (total > 0)).any():
        raise ValueError("No eligible shares")
    return np.divide(w, denom, out=np.zeros_like(w), where=denom > 0) * total


def predict(history, groups, *, start=0, allowed=None):
    """Возвращает прогнозы, вес ансамбля и согласованные суммы категорий."""
    x = _panel(history)
    if x.shape[1] < 104:
        raise ValueError("At least 104 weeks required")
    labels = np.asarray(groups)
    if labels.shape != (len(x),):
        raise ValueError("Group mismatch")
    if allowed is None:
        allowed = np.ones(len(x), bool)
    allowed = np.asarray(allowed)
    if allowed.shape != (len(x),) or allowed.dtype.kind != "b":
        raise ValueError("Eligibility mismatch")
    x = x * allowed[:, None]
    _, dev = _direct(x[:, :-13], 13, start)
    weight = fit_weight(x[:, -13:], x[:, -65:-52], dev)
    ridge, trees = _direct(x, 52, start)
    from catboost import CatBoostRegressor

    features, labels_y, query, level = _samples(x, 52, start)
    if np.ptp(labels_y) == 0:
        cat = np.broadcast_to(level * labels_y[0], (len(x), 52))
    else:
        learner = CatBoostRegressor(
            iterations=60,
            depth=5,
            learning_rate=0.1,
            loss_function="MAE",
            random_seed=17,
            thread_count=2,
            verbose=False,
            allow_writing_files=False,
        )
        learner.fit(features, labels_y)
        cat = np.maximum(
            0, learner.predict(query, thread_count=2).reshape(len(x), 52) * level
        )
    del features, query
    naive = x[:, -52:]
    ensemble = (1 - weight) * naive + weight * trees
    grouped = np.zeros_like(trees)
    totals = {}
    for group in np.unique(labels):
        mask = labels == group
        aggregate = x[mask].sum(0, keepdims=True)
        _, volume = _direct(aggregate, 52, start)
        # Сочетаем последние доли с профилем соответствующей недели.
        scores = 0.55 * x[mask, -13:].mean(1, keepdims=True) + 0.45 * naive[mask]
        scores += x[mask].mean(1, keepdims=True) * 0.01
        grouped[mask] = allocate(volume[0], scores, allowed[mask])
        totals[str(group)] = volume[0]
    activity = (x[:, -26:] > 0).mean(1, keepdims=True)
    recent = x[:, -4:].mean(1, keepdims=True)
    old = x[:, -26:-4].mean(1, keepdims=True)
    # Редкий спрос, новинки и снижение определяются только по истории.
    route = np.where(activity < 0.45, x[:, -26:].mean(1, keepdims=True), ensemble)
    route = np.where((old == 0) & (recent > 0), recent, route)
    route = np.where(
        (old > 0) & (recent < old * 0.4), 0.6 * recent + 0.4 * trees, route
    )
    values = {
        "CatBoost · прямой прогноз": cat,
        "Ridge · прямой прогноз": ridge,
        "LightGBM · прямой прогноз": trees,
        "Ансамбль · LightGBM и прошлый год": ensemble,
        "Категория и доля товара": grouped,
        "Маршрутизация по активности": route,
    }
    return {k: v * allowed[:, None] for k, v in values.items()}, weight, totals
