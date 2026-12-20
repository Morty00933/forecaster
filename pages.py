"""Сборка демо для GitHub Pages из синтетических данных."""

import gzip
import hashlib
import json
import os
import platform
import shutil
from datetime import UTC, datetime
from importlib.metadata import version
from pathlib import Path

from bakery.__main__ import TASKS
from bakery.cases import Studio
from bakery.experiments import experiment
from bakery.lab import calculate, lab_details
from bakery.market import CUT, START, stamps
from bakery.workspace import build_workspace, observations
from results import source_version
from vendor.forecast_math import weekly

dest = Path(os.environ.get("FORECAST_SITE", "_site"))


def write(key, value):
    raw = json.dumps(
        value, separators=(",", ":"), ensure_ascii=False, allow_nan=False
    ).encode()
    blob = gzip.compress(raw, compresslevel=2, mtime=0)
    (dest / (key + ".bin")).write_bytes(blob)
    return hashlib.sha256(blob).hexdigest()


if __name__ == "__main__":
    dest.mkdir(exist_ok=True)
    studio = Studio()
    today = datetime.now(UTC).date()
    release = source_version()
    for path in Path("bakery").glob("*"):
        if path.suffix in [".js", ".css", ".png"]:
            shutil.copy(path, dest)
    html = (
        Path("bakery/home.html")
        .read_text(encoding="utf-8")
        .replace('src="/', 'src="./')
        .replace('href="/', 'href="./')
    )
    (dest / "index.html").write_text(
        html.replace("<head>", '<head><script defer src="./snapshot.js"></script>'),
        encoding="utf-8",
    )
    write("catalog", studio.items)
    workspace = build_workspace(studio, today)
    for period in ("past", "future"):
        write("daily-" + period, workspace[period].pop("data"))
    workspace["batchSize"] = 32
    workspace.update(
        release=release,
        codes=[v["code"] for v in studio.items],
        build={
            "commit": os.environ.get("GITHUB_SHA"),
            "python": platform.python_version(),
            "platform": platform.system(),
            "packages": {
                name: version(name)
                for name in ("numpy", "lightgbm", "catboost", "scipy")
            },
        },
        blocks={},
    )
    write("cases", {k: studio.example(k) for k in TASKS})
    for period in (14, 52):
        reports = {
            v["code"]: studio.report(period, code=v["code"]) for v in studio.items
        }
        for scope in ("all", "top"):
            for field in ("family", "kind"):
                for key in [""] + sorted({v[field] for v in studio.items}):
                    if any(
                        (not key or v[field] == key) and (scope == "all" or v["top"])
                        for v in studio.items
                    ):
                        reports[scope + key] = studio.report(
                            period,
                            scope=scope,
                            **{"group" if field == "family" else "kind": key},
                        )
        write("view" + str(period), reports)
    for when, cut in [
        ("past", CUT),
        ("future", (today - START).days - today.weekday()),
    ]:
        for target in ("orders", "sales", "needs"):
            print(when, target, flush=True)
            variants, weight, baseline, cycle, steps = calculate(studio, cut, target)
            actual = None
            if when == "past" and target != "needs":
                actual = weekly(
                    studio.actual
                    if target == "orders"
                    else observations(studio.actual, CUT)["sales"]
                ).tolist()
            size = workspace["batchSize"]
            for start in range(0, len(studio.items), size):
                block = slice(start, start + size)
                key = f"{when}{target}-{start}"
                workspace["blocks"][key] = write(
                    key,
                    {
                        "key": key,
                        "release": release,
                        "codes": workspace["codes"][block],
                        "start": start,
                        **lab_details(studio, cut, target, block),
                        "dates": stamps(cut, 52, 7),
                        "end": stamps(cut + 363, 1, 1)[0],
                        "weight": weight,
                        "cycle": cycle[block].tolist() if target == "needs" else None,
                        "actual": actual[block] if actual is not None else None,
                        "steps": {k: v[block].tolist() for k, v in steps.items()},
                        "models": [[f, n, v[block].tolist()] for f, n, v in variants],
                    },
                )
            if target != "needs":
                for i in range(len(studio.items)):
                    key = f"ex-{when}-{target}-{i}"
                    workspace["blocks"][key] = write(
                        key,
                        {
                            **experiment(studio, today, target, when, i),
                            "release": release,
                        },
                    )
    write("periods", workspace)
