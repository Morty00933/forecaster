"""Сравнение моделей на общей истории. В кеше остаются только недельные объёмы."""

from functools import lru_cache
from threading import Lock
from time import perf_counter

import numpy as np

from vendor.forecast_evaluation import breakdown, compare, evaluate
from vendor.forecast_math import demand_shift, forecast, weekly
from vendor.forecast_ml import predict

from .market import CUT, START, stamps
from .workspace import history_panel, observations

_lock = Lock()


@lru_cache(maxsize=6)
def _run(studio, cutoff, target, explain_trees=True):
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

    diagnostics = {}
    contributions = {}
    models = forecast(
        hist,
        "orders" if target == "orders" else "sales",
        groups=[v["kind"] for v in studio.items],
        events=events,
        stores=stores,
        extra=extra,
        explain=explain,
    )
    timings = []
    begin = perf_counter()
    for name, days in models:
        if target == "needs":
            days = demand_shift(days, cycle)
        variants.append(("Математика", name, weekly(days)))
        timings.append((perf_counter() - begin) * 1000)
        begin = perf_counter()
    weight = None
    if target != "needs":
        models, weight, _ = predict(
            weekly(hist),
            [v["family"] for v in studio.items],
            start=start // 7,
            diagnostics=diagnostics,
            contributions=contributions if explain_trees else None,
        )
        variants.extend(("ML", name, m) for name, m in models.items())
        timings.extend(
            diagnostics.pop(k + "_ms")
            for k in ("cat", "ridge", "trees", "ensemble", "category", "route")
        )
    diagnostics["ms"] = timings
    flags = events[:, :728]
    weeks = np.where(flags, np.nan, hist).reshape(len(hist), 104, 7)
    clean = np.where(np.isnan(weeks), np.nanmedian(weeks, 1, keepdims=True), weeks)
    previous = clean[:, -52:].reshape(len(hist), 364)
    if target == "needs":
        previous = demand_shift(np.column_stack((previous, previous[:, :extra])), cycle)
    return (
        (variants, weight, weekly(hist[:, -364:]), cycle, steps),
        diagnostics,
        weekly(previous),
        contributions,
    )


def calculate(studio, cutoff, target):
    return _run(studio, cutoff, target)[0]


def _clear():
    _run.cache_clear()
    _assignments.cache_clear()


calculate.cache_clear = _clear


def _fact(studio, target):
    return weekly(
        studio.actual
        if target == "orders"
        else observations(studio.actual, CUT)["sales"]
    )


@lru_cache(maxsize=2)
def _assignments(studio, target):
    actual = _fact(studio, target)
    variants = calculate(studio, CUT, target)[0]
    errors = [np.abs(panel - actual).sum(1) for _, _, panel in variants]
    return np.argmin(errors, axis=0)


def lab_details(studio, cutoff, target, ix):
    result, info, previous, _ = _run(studio, cutoff, target)
    baseline = result[2]
    return {
        "diagnostics": info,
        "previous": previous[ix].tolist(),
        "baseline": None if target == "needs" else baseline[ix].tolist(),
        "assignment": _assignments(studio, target)[ix].tolist()
        if cutoff >= CUT + 364 and target != "needs"
        else None,
    }


def report(studio, today, target, when, ids, *, detail=False):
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
        extra = lab_details(studio, cutoff, target, ix) if detail else {}
    actual = None
    if when == "past" and target != "needs":
        actual = _fact(studio, target)[ix]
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
        **extra,
        **(
            {
                "panel": {
                    "actual": actual.tolist() if actual is not None else None,
                    "values": [v[ix].tolist() for _, _, v in variants],
                }
            }
            if detail
            else {}
        ),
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
