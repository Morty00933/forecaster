"""Сравнение моделей на общей истории. В кеше остаются только недельные объёмы."""

from functools import lru_cache
from threading import Lock

import numpy as np

from vendor.forecast_evaluation import breakdown, compare, evaluate
from vendor.forecast_math import demand_shift, forecast, weekly
from vendor.forecast_ml import predict

from .market import CUT, START, stamps
from .workspace import history_panel, observations

_lock = Lock()


@lru_cache(maxsize=6)
def calculate(studio, cutoff, target):
    start = cutoff - 728
    hist = history_panel(studio, cutoff)[:, start:]
    if target != "orders":
        hist = observations(hist, start)["sales"]
    row = np.arange(len(hist))[:, None]
    cycle = 1 + row[:, 0] % 5
    extra = int(cycle.max()) if target == "needs" else 0
    events = (np.arange(start, cutoff + 364 + extra) + 5 * row) % 37 < 5
    stores = 20 + row % 9 + np.arange(start, cutoff) // 91
    variants = []
    steps = {}

    def explain(base, weekday, season, event, result):
        def aggregate(x):
            if target == "needs":
                x = demand_shift(x, cycle)
            return weekly(x)

        steps.update(
            base=base * 7,
            weekday=aggregate(weekday),
            season=aggregate(weekday * season),
            event=aggregate(result),
        )

    for name, days in forecast(
        hist,
        "orders" if target == "orders" else "sales",
        groups=[v["kind"] for v in studio.items],
        events=events,
        stores=stores,
        extra=extra,
        explain=explain,
    ):
        if target == "needs":
            days = demand_shift(days, cycle)
        variants.append(("Математика", name, weekly(days)))
    weight = None
    if target != "needs":
        models, weight, _ = predict(
            weekly(hist), [v["family"] for v in studio.items], start=start // 7
        )
        variants.extend(("ML", name, m) for name, m in models.items())
    return variants, weight, weekly(hist[:, -364:]), cycle, steps


def report(studio, today, target, when, ids):
    if target not in ("sales", "orders", "needs") or when not in ("past", "future"):
        raise ValueError("Invalid scenario")
    parts = ids.split(",")
    if len(parts) > len(studio.items) or not all(
        v.isascii() and v.isdigit() and len(v) <= 3 for v in parts
    ):
        raise ValueError("Invalid selection")
    ix = [int(v) for v in parts]
    if len(set(ix)) != len(ix) or max(ix) >= len(studio.items):
        raise ValueError("Duplicate or unknown item")
    cutoff = CUT if when == "past" else (today - START).days - today.weekday()
    if cutoff < 728:
        raise ValueError("Insufficient history")
    with _lock:
        variants, weight, baseline, cycle, steps = calculate(studio, cutoff, target)
    actual = None
    if when == "past" and target != "needs":
        fact = (
            studio.actual
            if target == "orders"
            else observations(studio.actual, CUT)["sales"]
        )
        actual = weekly(fact[ix])
    rows = []
    for family, name, panel in variants:
        p = panel[ix]
        record = {"name": name, "family": family, "values": p.sum(0).tolist()}
        if actual is not None:
            record["metrics"] = evaluate(actual, p)
            record["quarters"] = [v["fa"] for v in breakdown(actual, p)]
        rows.append(record)
    reference = None
    if actual is not None:
        best = max(range(len(rows)), key=lambda i: rows[i]["metrics"]["fa"] or 0)
        reference = {
            "name": rows[best]["name"],
            "metrics": evaluate(actual, baseline[ix]),
            "comparison": compare(actual, variants[best][2][ix], baseline[ix]),
        }
    return {
        "dates": stamps(cutoff, 52, 7),
        "end": stamps(cutoff + 363, 1, 1)[0],
        "count": len(ix),
        "models": rows,
        "steps": {
            k: np.broadcast_to(v[ix].sum(0), (52,)).tolist() for k, v in steps.items()
        },
        "actual": actual.sum(0).tolist() if actual is not None else None,
        "reference": reference,
        "weight": weight,
        "cycle": [int(cycle[ix].min()), int(cycle[ix].max())]
        if target == "needs"
        else None,
    }
