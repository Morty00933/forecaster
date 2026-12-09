"""Искусственная история сети пекарен. Объём измеряется в упаковках."""

from datetime import date, timedelta
from itertools import product

import numpy as np

START = date(2023, 1, 2)
CUT = 728
SIZE = 762
RANGES = {
    "Хлеб": [
        "Бородинский",
        "Ржаной",
        "Цельнозерновой",
        "Пшеничный",
        "Льняной",
        "Гречневый",
        "Дарницкий",
        "Овсяный",
    ],
    "Выпечка": [
        "Круассан",
        "Рогалик",
        "Слойка",
        "Улитка",
        "Сдоба",
        "Плетёнка",
        "Ватрушка",
        "Булочка",
    ],
    "Десерты": [
        "Кекс",
        "Брауни",
        "Маффин",
        "Рулет",
        "Чизкейк",
        "Тарт",
        "Эклер",
        "Пирожное",
    ],
    "Сухая выпечка": [
        "Печенье",
        "Галеты",
        "Сушки",
        "Сухари",
        "Пряники",
        "Крекеры",
        "Хлебцы",
        "Баранки",
    ],
}
RECIPES = [
    [
        "с семенами",
        "с отрубями",
        "с кунжутом",
        "с тмином",
        "с орехами",
        "с кориандром",
        "с маком",
        "с изюмом",
    ],
    [
        "с яблоком",
        "с вишней",
        "с шоколадом",
        "с творогом",
        "с корицей",
        "с миндалём",
        "с маком",
        "с грушей",
    ],
    [
        "с карамелью",
        "с малиной",
        "с шоколадом",
        "с лимоном",
        "с ванилью",
        "с клубникой",
        "с кокосом",
        "с черникой",
    ],
    [
        "с кунжутом",
        "с маком",
        "с корицей",
        "с какао",
        "с ванилью",
        "с орехами",
        "с мёдом",
        "с изюмом",
    ],
]


def catalog():
    rows = []
    for group, (family, types) in enumerate(RANGES.items()):
        for subtype, flavour, grams in product(
            types, RECIPES[group], ([250, 350, 450] if group == 0 else [100, 150, 200])
        ):
            label = f"{subtype} {flavour}, {grams} г"
            rows.append(
                {
                    "code": f"P{len(rows) + 1001}",
                    "family": family,
                    "kind": subtype,
                    "label": label,
                }
            )
    return rows[:SIZE]


def series(length=CUT + 364, offset=0):
    rng = np.random.default_rng(1326)
    day = np.arange(length) + offset
    item = np.arange(SIZE)[:, None]
    rate = rng.lognormal(3.2, 0.72, (SIZE, 1))
    if offset:
        rng = np.random.default_rng(1326 + offset)
    deal = (day + item * 5) % 37 < 5
    weekend = np.where(day % 7 >= 5, 1.19, 1.0)
    annual = 1 + 0.13 * np.cos(2 * np.pi * (day + item % 65) / 364)
    trend = 1 + 0.00012 * day
    # Поток покупателей меняется одновременно во всей сети.
    traffic = rng.lognormal(-0.0032, 0.08, day.size)
    mean = rate * weekend * annual * trend * (1 + deal * 0.39) * traffic
    return rng.poisson(mean), deal


def top(history):
    return np.argsort(-history[:, -364:].sum(axis=1), kind="stable")[:100]


def stamps(offset, count, stride):
    return [
        (START + timedelta(days=offset + j * stride)).isoformat() for j in range(count)
    ]


def regression(history, calendar):
    """Общая ridge-регрессия. Для каждого товара своя шкала заказов."""
    width = history.shape[1]
    if width < 56 or calendar.shape != (len(history), width + 14):
        raise ValueError("Нужны полные дни обучения и 14 дат календаря")
    scale = np.maximum(1, history[:, -56:].mean(axis=1, keepdims=True))

    def matrix(days):
        angle = days * 2 * np.pi / 364
        return np.stack(
            np.broadcast_arrays(
                np.ones(len(days)),
                days % 7 >= 5,
                np.cos(angle),
                np.sin(angle),
                calendar[:, days],
            ),
            axis=-1,
        ).reshape(-1, 5)

    x = matrix(np.arange(width - 56, width))
    y = (history[:, -56:] / scale).ravel()
    beta = np.linalg.solve(x.T @ x + np.diag([0, 5, 50, 50, 10]), x.T @ y)
    return np.maximum(
        0, (matrix(np.arange(width, width + 14)) @ beta).reshape(-1, 14) * scale
    )


def yearly(history):
    """Усреднение двух сезонов с оценкой изменения уровня."""
    weeks = history[:, -728:].reshape(len(history), 2, 52, 7).sum(axis=3)
    prior, current = weeks.transpose(1, 0, 2)
    growth = np.clip((1 + current.sum(1)) / (1 + prior.sum(1)), 0.85, 1.15)[:, None]
    return (0.65 * current + 0.35 * prior * growth) * growth


def score(actual, forecast):
    if (
        actual.shape != forecast.shape
        or not actual.size
        or any(not np.isfinite(a).all() or a.min() < 0 for a in (actual, forecast))
    ):
        raise ValueError("Нужны сопоставимые ряды")
    delta = forecast - actual
    total = float(actual.sum())
    return {
        "actual": int(total),
        "estimate": round(float(forecast.sum())),
        "fa": round(max(0, 1 - abs(delta).sum() / total) * 100, 1) if total else None,
        "bias": round(float(delta.sum() / total) * 100, 1) if total else None,
        "mae": round(float(abs(delta).mean()), 1),
    }
