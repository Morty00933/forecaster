"""Read the exact panels built for GitHub Pages, without training another model."""

import argparse
import gzip
import json
import os
from hashlib import sha256
from pathlib import Path

import numpy as np

from bakery.market import CUT, SIZE, catalog, stamps
from vendor.forecast_evaluation import breakdown, compare, evaluate

SITE = Path(os.environ.get("FORECAST_SITE", "_site"))
ROOT = Path(__file__).resolve().parent
TARGETS = ("orders", "sales")


def source_version():
    """Fingerprint the calculation, independent of OS, checkout path and build date."""
    sources = [
        ROOT / "bakery" / f"{m}.py"
        for m in ("market", "workspace", "lab", "cases", "experiments")
    ]
    sources.extend(sorted((ROOT / "vendor").glob("*/*.py")))
    sources.append(ROOT / "requirements.txt")
    h = sha256()
    for path in sources:
        h.update(path.relative_to(ROOT).as_posix().encode() + b"\0")
        h.update(path.read_text(encoding="utf-8").encode() + b"\0")
    return "weekly-" + h.hexdigest()[:16]


def _read(site, key, digest=None):
    raw = (site / (key + ".bin")).read_bytes()
    if digest is not None and sha256(raw).hexdigest() != digest:
        raise ValueError(f"{key}: checksum mismatch")
    return json.loads(gzip.decompress(raw))


def _panel(values, count):
    if not isinstance(values, list) or any(
        not isinstance(row, list) or any(isinstance(v, bool) for v in row)
        for row in values
    ):
        raise ValueError("Expected numeric weekly observations")
    a = np.asarray(values)
    if (
        a.shape != (count, 52)
        or a.dtype.kind not in "iuf"
        or not np.isfinite(a).all()
        or (a < 0).any()
    ):
        raise ValueError("Expected complete, nonnegative weekly observations")
    return a


def read_history(target, site=SITE):
    if target not in TARGETS:
        raise ValueError("Unknown historical target")
    meta = _read(site, "periods")
    products = _read(site, "catalog")
    size = meta["batchSize"]
    codes = [it["code"] for it in catalog()]
    if (
        type(size) is not int
        or not 1 <= size <= SIZE
        or meta["release"] != source_version()
        or len(set(codes)) != SIZE
        or meta["codes"] != codes
        or [p["code"] for p in products] != codes
    ):
        raise ValueError("Incompatible release or assortment")
    starts = range(0, SIZE, size)
    prefix = f"past{target}-"
    expected = {prefix + str(i) for i in starts}
    if expected != {p.stem for p in site.glob(prefix + "*.bin")} or expected != {
        key for key in meta["blocks"] if key.startswith(prefix)
    }:
        raise ValueError("Missing or unexpected block")
    dates = stamps(CUT, 52, 7)
    actual, baseline, matrices = [], [], []
    names = weight = None
    for start in starts:
        key = prefix + str(start)
        digest = meta["blocks"][key]
        if not isinstance(digest, str) or len(digest) != 64:
            raise ValueError(f"{key}: missing checksum")
        part = _read(site, key, digest)
        count = min(size, SIZE - start)
        titles = [(f, n) for f, n, _ in part["models"]]
        if not start:
            names, weight = titles, part["weight"]
        if (
            part["key"] != key
            or part["start"] != start
            or part["release"] != meta["release"]
            or part["codes"] != codes[start : start + size]
            or part["dates"] != dates
            or part["end"] != stamps(CUT + 363, 1, 1)[0]
            or len({n for _, n in titles}) != 39
            or titles != names
            or [f for f, _ in titles] != ["Математика"] * 33 + ["ML"] * 6
            or part["weight"] != weight
            or not 0 <= weight <= 1
        ):
            raise ValueError(f"{key}: changed order, model, period or weight")
        actual.append(_panel(part["actual"], count))
        baseline.append(_panel(part["baseline"], count))
        matrices.append(np.stack([_panel(v, count) for _, _, v in part["models"]]))
    facts = np.concatenate(actual)
    base = np.concatenate(baseline)
    top = sorted(meta["past"]["leaders"])
    ranks = sorted(np.argsort(-base.sum(axis=1), kind="stable")[:100])
    if top != ranks and target == "orders":
        raise ValueError("TOP-100 must use historical orders")
    if top != [i for i, p in enumerate(products) if p["top"]] or len(top) != 100:
        raise ValueError("Invalid TOP-100")
    return facts, base, names, np.concatenate(matrices, axis=1), weight, top


def routing(matrices, fact, baseline):
    split = 26
    loss = np.abs(matrices[:, :, :split] - fact[:, :split]).sum(axis=2)
    common = int(loss.sum(axis=1).argmin())
    indices = loss.argmin(axis=0)

    def score(forecast):
        result = evaluate(fact[:, split:], forecast[:, split:])
        return {key: result[key] for key in ("fa", "bias", "peak_error", "coverage")}

    return {
        "split": split,
        "count": int(np.unique(indices).size),
        "model": common,
        "common": score(matrices[common]),
        "baseline": score(baseline),
        "individual": score(matrices[indices, np.arange(len(indices))]),
    }


def summarize(target, site=SITE):
    actual, baseline, names, matrices, weight, top = read_history(target, site)
    rows = []
    for i, ((family, name), panel) in enumerate(zip(names, matrices, strict=True)):
        same = next(
            (names[j][1] for j in range(i) if np.array_equal(matrices[j], panel)), None
        )
        rows.append(
            dict(
                name=name,
                family=family,
                same=same,
                volume=float(panel.sum()),
                quarters=[r["fa"] for r in breakdown(actual, panel)],
                **evaluate(actual, panel),
            )
        )
    winner = max(
        (i for i, row in enumerate(rows) if row["passed"]), key=lambda i: rows[i]["fa"]
    )
    result = {
        "models": rows,
        "weight": round(weight, 4),
        "selected": winner,
        "routing": routing(matrices, actual, baseline),
        "start": stamps(CUT, 1, 1)[0],
        "end": stamps(CUT + 363, 1, 1)[0],
        "baseline": evaluate(actual, baseline)["fa"],
        "comparison": compare(actual, matrices[winner], baseline),
    }
    if target == "orders":
        sample = _read(
            site,
            "ex-past-orders-207",
            _read(site, "periods")["blocks"]["ex-past-orders-207"],
        )
        parts = sample["shap"]["LightGBM"][0]
        value = matrices[35, 207, 0]
        if (
            sample["id"] != 207
            or sample["target"] != target
            or sample["release"] != source_version()
            or sample["start"] != result["start"]
            or len(parts) != 16
            or abs(sum(parts) - value) > 1e-7
        ):
            raise ValueError("Incompatible attribution for P1208")
        result["example"] = {
            "code": catalog()[207]["code"],
            "base": parts[-1],
            "effect": sum(parts[:-1]),
            "forecast": float(value),
        }
    checks = {}
    for key, ids in (("all", list(range(SIZE))), ("top", top), ("one", [0])):
        fact = actual[ids]
        checks[key] = {
            "ids": ids,
            "fact": float(fact.sum()),
            "models": [
                dict(
                    name=names[i][1],
                    volume=float(p[ids].sum()),
                    quarters=[q["fa"] for q in breakdown(fact, p[ids])],
                    **evaluate(fact, p[ids]),
                )
                for i, p in enumerate(matrices)
            ],
        }
    return result, checks


def encoded(data):
    # Decimal output is stable against machine-level noise in linear algebra.
    def clean(x):
        if isinstance(x, dict):
            return {k: clean(v) for k, v in x.items()}
        if isinstance(x, list):
            return [clean(v) for v in x]
        if isinstance(x, float):
            return round(x, 4 if abs(x) > 10000 else 8 if abs(x) > 1 else 11)
        return x

    return json.dumps(clean(data), ensure_ascii=False, allow_nan=False, indent=2) + "\n"


def export(site=SITE):
    scores, checks = {}, {}
    for target in TARGETS:
        scores[target], checks[target] = summarize(target, site)
    return {"release": source_version(), "scores": scores}, checks


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--freeze",
        action="store_true",
        help="Approve a new release locally after comparing both builds",
    )
    args = parser.parse_args()
    report, references = export()
    text = encoded(report)
    digest = sha256(text.encode()).hexdigest()
    lock = ROOT / "docs" / "results.sha256"
    if args.freeze:
        lock.write_text(digest + "\n", encoding="ascii", newline="\n")
    if digest != lock.read_text(encoding="ascii").strip():
        raise SystemExit(f"Unapproved historical results {digest}, publishing blocked")
    (SITE / "results.json").write_text(text, encoding="utf-8", newline="\n")
    (SITE / "checks.json").write_text(
        encoded(references), encoding="utf-8", newline="\n"
    )
    print(report["release"], sha256(text.encode()).hexdigest())
    for target, row in report["scores"].items():
        selected = row["models"][row["selected"]]
        print(
            target,
            selected["name"],
            selected["rows"],
            f"FA {selected['fa']:.2%}",
            f"BIAS {selected['bias']:.2%}",
        )
