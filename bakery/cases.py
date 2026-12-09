"""Независимые учебные задачи. Каждый результат можно показать таблицей."""

import math
from collections import Counter

import numpy as np

from .market import CUT, SIZE, catalog, regression, score, series, stamps, top, yearly


def distribute(units, weights):
    if not weights or min(weights) < 0 or not sum(weights) or units < 0:
        raise ValueError("Нужны объём и положительная сумма весов")
    share = [units * w / sum(weights) for w in weights]
    boxes = [math.floor(x) for x in share]
    for k in sorted(range(len(boxes)), key=lambda i: boxes[i] - share[i])[
        : units - sum(boxes)
    ]:
        boxes[k] += 1
    return boxes


def switches(layers):
    enabled = {"Акция": True, "Сезон": True, "Погода": False}
    selected = {key: "Сеть" for key in enabled}
    for scope, values in layers:
        for key, flag in values.items():
            if key not in enabled or type(flag) is not bool:
                raise ValueError("Некорректное правило")
            enabled[key] = flag
            selected[key] = scope
    return [[key, "Да" if on else "Нет", selected[key]] for key, on in enabled.items()]


def monitor(signal):
    """Открываем после двух нарушений подряд. Три чистых кадра закрывают событие."""
    alarms = clean = 0
    active = False
    for mark in signal:
        alarms = alarms + 1 if mark == "!" else 0
        clean = clean + 1 if mark == "+" else 0
        if alarms >= 2:
            active = True
        if clean >= 3:
            active = False
        yield "Проверить" if active else "—"


def stock(needs, initial, receipts):
    for i, wanted in enumerate(needs):
        available = initial + receipts.get(i, 0)
        sold = min(available, wanted)
        initial = available - sold
        yield [i + 1, receipts.get(i, 0), wanted, initial, wanted - sold]


def abc(values):
    total = sum(values)
    count = Counter()
    running = 0
    for value in sorted(values, reverse=True):
        tier = "A" if running < total * 0.8 else "B" if running < total * 0.95 else "C"
        count[tier] += 1
        running += value
    return count


def weather(days):
    for i, t in enumerate(days, 1):
        if t is not None and not math.isfinite(t):
            raise ValueError("Ошибка температуры")
        yield [
            i,
            t if t is not None else "Нет данных",
            max(0, 18 - t) if t is not None else "—",
        ]


class Studio:
    def __init__(self):
        self.items = catalog()
        values, self.deal = series()
        self.past = values[:, :CUT]
        self.actual = values[:, CUT:]
        leaders = set(top(self.past))
        for i, row in enumerate(self.items):
            row["top"] = i in leaders
        self.windows = {
            14: (
                values[:, CUT : CUT + 14],
                np.rint(regression(self.past, self.deal[:, : CUT + 14])),
            ),
            52: (
                values[:, CUT:].reshape(SIZE, 52, 7).sum(2),
                np.rint(yearly(self.past)),
            ),
        }

    def report(self, period, group="", kind="", code="", scope="all"):
        if scope not in ("all", "top") or period not in self.windows:
            raise ValueError("Неизвестный режим")
        ids = [
            i
            for i, v in enumerate(self.items)
            if (scope == "all" or v["top"])
            and (not group or group == v["family"])
            and (not kind or kind == v["kind"])
            and (not code or code == v["code"])
        ]
        if not ids:
            raise ValueError("В выборке нет товаров")
        a, b = [array[ids] for array in self.windows[period]]
        stride = 1 if period == 14 else 7
        volume = a.sum(0)
        plan = b.sum(0).astype(int)
        flags = (
            self.deal[ids, CUT : CUT + period * stride]
            .reshape(len(ids), period, stride)
            .any(2)
            .sum(0)
        )
        return {
            "count": len(ids),
            "metrics": score(a, b),
            "dates": stamps(CUT, period, stride),
            "actual": volume.tolist(),
            "plan": plan.tolist(),
            "promos": flags.tolist(),
        }

    def example(self, key):
        h = self.past
        if key in ("daily", "year", "review"):
            return self.report(
                52 if key == "year" else 14, scope="top" if key == "review" else "all"
            )
        if key == "campaign":
            rows = []
            for name in dict.fromkeys(p["family"] for p in self.items):
                ix = [i for i, p in enumerate(self.items) if p["family"] == name]
                y = h[ix, -364:]
                mask = self.deal[ix, CUT - 364 : CUT]
                reg = y[~mask].mean()
                sale = y[mask].mean()
                rows.append(
                    [
                        name,
                        round(float(reg), 1),
                        round(float(sale), 1),
                        f"{sale / reg - 1:+.1%}",
                    ]
                )
            return ["Категория", "Без акции", "На акции", "Разница"], rows
        if key == "rules":
            return ["Фактор", "Включён", "Решение"], switches(
                [
                    ("Хлеб", {"Акция": False}),
                    ("Бородинский", {"Погода": True}),
                    ("P1001", {"Акция": True}),
                ]
            )
        if key == "partners":
            buyers = np.random.default_rng(92).integers(1, 600, 80) ** 2
            counts = abc(buyers.tolist())
            return ["Класс", "Клиенты", "Доля клиентов"], [
                [k, v, f"{v / len(buyers):.1%}"] for k, v in counts.items()
            ]
        if key == "dispatch":
            qty = int(self.windows[14][1][0, :7].sum())
            weights = [3, 0, 2, 0, 3, 1, 0]
            return ["День", "Вес", "Упаковки"], list(
                map(
                    list,
                    zip(
                        ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
                        weights,
                        distribute(qty, weights),
                    ),
                )
            )
        if key == "batches":
            needs = self.windows[14][1][0, :7].astype(int).tolist()
            return ["День", "Выпуск", "Заказы", "Остаток", "Дефицит"], list(
                stock(needs, 2 * needs[0], {2: sum(needs[2:5]), 5: sum(needs[5:])})
            )
        if key == "climate":
            return ["День", "Воздух, °C", "Градусо-дни отопления"], list(
                weather([1, 0, -2, None, 3, 4, 0])
            )
        if key == "safety":
            return ["Кадр", "Маска", "Шапочка"], list(
                map(list, zip(range(1, 10), monitor("!!?+++!++"), monitor("++!!??+++")))
            )
        raise ValueError("Неизвестный пример")
