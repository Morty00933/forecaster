"""Открытые варианты расчётов на полных рядах от понедельника до воскресенья."""

import numpy as np

from .profiles import profile


def ratio(a, b):
    return np.divide(
        a, b, out=np.ones(np.broadcast_shapes(a.shape, b.shape)), where=b > 0
    )


def forecast(
    history, target, *, groups=None, events=None, stores=None, extra=0, explain=None
):
    """Генератор пар (название, прогноз). Календарь событий включает историю и горизонт."""
    x = np.asarray(history, float)
    if (
        target not in ("sales", "orders")
        or x.ndim != 2
        or not x.size
        or x.shape[1] < 728
        or x.shape[1] % 7
        or not np.isfinite(x).all()
        or (x < 0).any()
    ):
        raise ValueError("Need a sales or orders panel with at least 104 full weeks")
    if not isinstance(extra, int) or not 0 <= extra <= 364:
        raise ValueError("Invalid tail")
    n, t = x.shape
    h = 364 + extra
    idx = np.arange(h) % 364
    if events is None:
        raise ValueError(
            "Provide a known event calendar, including explicit non-event days"
        )
    flags = np.asarray(events)
    if flags.shape != (n, t + h) or not np.isin(flags, [0, 1]).all():
        raise ValueError("Invalid calendar")
    past = flags[:, :t].astype(bool)
    future = flags[:, t:].astype(bool)
    # Замена событий медианой того же дня недели исключает повторный подъём.
    weeks = x.reshape(n, -1, 7)
    mask = past.reshape(n, -1, 7)
    if mask.all(1).any():
        raise ValueError("No regular weekday observations")
    dow = np.nanmedian(np.where(mask, np.nan, weeks), axis=1)
    regular = np.where(mask, dow[:, None, :], weeks).reshape(n, t)
    raw, smoothed = profile(regular, groups)
    season = smoothed[:, idx // 7]
    unfiltered = raw[:, idx // 7]
    smooth_hist = np.repeat(smoothed, 7, axis=1)
    calendar = (regular[:, -364:] + regular[:, -728:-364]) / 2
    calendar = ratio(calendar, calendar.mean(1, keepdims=True))
    annual = regular[:, -364:]
    base = np.median(annual, 1, keepdims=True)
    by_day = np.median(annual.reshape(n, 52, 7), 1)[:, idx % 7]
    trend = ratio(
        annual[:, -91:].sum(1, keepdims=True),
        regular[:, -455:-364].sum(1, keepdims=True),
    ).clip(0.7, 1.3)
    last = annual[:, idx] * trend
    adjusted = last * ratio(season, unfiltered).clip(0.5, 2)
    # Подъём измеряется относительно обычного уровня соответствующего дня.
    typical = np.broadcast_to(dow[:, None, :], weeks.shape)
    uplift = ratio((weeks * mask).sum((1, 2)), (typical * mask).sum((1, 2))).clip(
        0.25, 5
    )[:, None]
    event = np.where(future, uplift, 1)
    annual_model = by_day * season
    holiday = annual_model * event
    if explain is not None:
        # Используем компоненты самого расчёта до округления и сдвига.
        explain(base=base, weekday=by_day, season=season, event=event, result=holiday)

    def recent(k, weekday=True):
        window = regular[:, -7 * k :]
        if weekday:
            level = np.median(window.reshape(n, k, 7), 1)[:, idx % 7]
        else:
            level = np.median(window, 1, keepdims=True)
        return level * ratio(season, smooth_hist[:, -7 * k :].mean(1, keepdims=True))

    def local(k):
        return calendar[:, idx] * ratio(
            annual[:, -7 * k :].mean(1, keepdims=True),
            calendar[:, -7 * k :].mean(1, keepdims=True),
        )

    short = recent(4)
    daily = local(8)
    if target == "orders":
        for k in (4, 8, 13, 26, 39, 52):
            for weekday in (False, True):
                label = "по дням недели" if weekday else "общая"
                yield f"Медиана {k} нед. · {label}", recent(k, weekday)
        yield "Год · медиана и сезон", base * unfiltered
        yield "Год · дни недели и сезон", by_day * unfiltered
        yield "Год · медиана и сглаженный сезон", base * season
        yield "Год · дни недели и сглаженный сезон", annual_model
        yield "Прошлый год · тренд", last
        yield "Прошлый год · коррекция профиля", adjusted
        for k in (4, 8, 12):
            yield f"Календарь · база {k} нед.", local(k)
        yield "События · годовой профиль", base * unfiltered * event
        yield "События · сглаженный профиль", base * season * event
        yield "События · дни недели", holiday
        for weight in (50, 70, 30):
            yield (
                f"Недавний уровень {weight}% + год",
                (weight * short + (100 - weight) * annual_model) / 100,
            )
        for weight in (50, 30):
            yield (
                f"Недавний уровень {weight}% + события",
                (weight * short + (100 - weight) * holiday) / 100,
            )
        yield "Календарь и год поровну", (daily + annual_model) / 2
        yield "Календарь 70% + события", 0.7 * daily + 0.3 * holiday
        yield "Прошлый год и события поровну", (last + holiday) / 2
        yield (
            "Недавний уровень, календарь и события",
            0.4 * short + 0.3 * daily + 0.3 * holiday,
        )
        return

    outlets = np.asarray(stores, float)
    if (
        outlets.shape != (n, t)
        or not np.isfinite(outlets).all()
        or (outlets <= 0).any()
    ):
        raise ValueError("Sales require positive store counts")
    per_store = np.median(regular[:, -84:] / outlets[:, -84:], axis=1, keepdims=True)
    stable = per_store * outlets[:, -28:].mean(1, keepdims=True) * season
    seasonal_stores = per_store * outlets[:, -364:][:, idx] * season
    yield "Календарь двух лет", calendar[:, idx] * annual.mean(1, keepdims=True)
    for k in (13, 26, 52):
        yield (
            f"Среднее {k} нед. с сезонностью",
            annual[:, -7 * k :].mean(1, keepdims=True)
            * ratio(season, smooth_hist[:, -7 * k :].mean(1, keepdims=True)),
        )
    yield "Медиана 4 нед. по дням", short
    yield "Год · медиана и сезон", base * unfiltered
    yield "Год · сглаженный сезон", base * season
    yield "Год · дни недели", annual_model
    # Для исторических вариантов событие повторяется через 364 дня.
    repeat = np.where(past[:, -364:][:, idx], uplift, 1)
    for title, value in (
        ("Медиана", base * unfiltered),
        ("Сглаживание", base * season),
        ("Дни недели", annual_model),
    ):
        yield title + " · прошлые акции", value * repeat
    yield "Календарь · недавняя база", daily
    yield "На точку · постоянная сеть", stable
    yield "На точку · сезонная сеть", seasonal_stores
    yield "Прошлый год · тренд", last
    yield "Прошлый год · коррекция профиля", adjusted

    promo = short * event
    for weight in (50, 70, 90):
        yield (
            f"Акции {weight}% + год",
            (weight * promo + (100 - weight) * annual_model) / 100,
        )
    yield "Смена режима в дни акции", np.where(future, promo, annual_model)
    for weight in (50, 70, 90):
        yield (
            f"Акции {weight}% + календарь в дни акции",
            np.where(future, (weight * promo + (100 - weight) * daily) / 100, daily),
        )
    for title, value in (
        ("Дни недели", annual_model),
        ("Медиана", base * unfiltered),
        ("Сглаживание", base * season),
        ("Календарь", daily),
    ):
        yield title + " · план акций", value * event
    yield (
        "Акции · плавный подъём",
        annual_model * np.where(future, 1 + 0.75 * (uplift - 1), 1),
    )
    yield "Прошлый год · перенос акций", last * event
    yield "На точку · сеть и акции", stable * event
    yield "На точку · сезонная сеть и акции", seasonal_stores * event
    yield "Акции · база 4 нед.", recent(4, False) * event
    yield "Акции · база 12 нед. по дням", recent(12) * event
