"""Run after pages.py. A temporary copy holds all malformed input fixtures."""

import gzip
import json
import re
import runpy
import shutil
import tempfile
import unittest
from hashlib import sha256
from pathlib import Path

from results import ROOT, SITE, TARGETS, read_history


class ReleaseTests(unittest.TestCase):
    def test_examples(self):
        for file in ("README.md", "README.en.md", "docs/choice.md"):
            self.assertIn(
                "python results.py", (ROOT / file).read_text(encoding="utf-8")
            )
        file = "docs/choice.md"
        text = (ROOT / file).read_text(encoding="utf-8")
        examples = re.findall(r"```python\n(.+?)\n```", text, re.DOTALL)
        self.assertEqual(len(examples), 1)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "documented_example.py"
            path.write_text(examples[0], encoding="utf-8")
            runpy.run_path(str(path))

    def test_published_tables(self):
        scores = json.loads((SITE / "results.json").read_text(encoding="utf-8"))[
            "scores"
        ]
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        choice = (ROOT / "docs/choice.md").read_text(encoding="utf-8")
        for key, title, first in (
            ("orders", "Заказы", "События · дни недели"),
            ("sales", "Продажи", "На точку · сезонная сеть и акции"),
        ):
            by_name = {row["name"]: row for row in scores[key]["models"]}
            for name in (first, "Ансамбль · LightGBM и прошлый год"):
                row = by_name[name]
                values = f"{row['fa']:.2%} | {row['bias']:+.2%} | {row['mae']:.2f}"
                values = values.replace(".", ",").replace("-", "−")
                self.assertRegex(
                    readme, rf"\| {title} \| [^|]+ \| {re.escape(values)} \|"
                )
                if key == "orders":
                    peak = f"{row['peak_error']:.2%}".replace(".", ",")
                    self.assertIn(f"| {values} | {peak} |", choice)

    def test_blocks(self):
        meta = json.loads(gzip.decompress((SITE / "periods.bin").read_bytes()))
        for key, digest in meta["blocks"].items():
            self.assertEqual(
                sha256((SITE / (key + ".bin")).read_bytes()).hexdigest(), digest
            )
        for target in TARGETS:
            self.assertEqual(len(list(SITE.glob("past" + target + "-*.bin"))), 24)
            facts, _, _, models, _, _ = read_history(target)
            self.assertEqual(facts.shape, (762, 52))
            self.assertEqual(models.shape, (39, 762, 52))

    def test_reject_corruption_and_rollback(self):
        with tempfile.TemporaryDirectory() as folder:
            site = Path(folder)
            for path in [
                SITE / "catalog.bin",
                SITE / "periods.bin",
                *SITE.glob("pastorders-*.bin"),
            ]:
                shutil.copyfile(path, site / path.name)
            meta_file = site / "periods.bin"
            key = "pastorders-0"
            path = site / (key + ".bin")
            raw = path.read_bytes()
            meta = json.loads(gzip.decompress(meta_file.read_bytes()))
            path.unlink()
            with self.assertRaises(ValueError):
                read_history("orders", site)
            path.write_bytes(
                (site / f"pastorders-{meta['batchSize']}.bin").read_bytes()
            )
            with self.assertRaisesRegex(ValueError, "checksum"):
                read_history("orders", site)
            for mutation in [
                lambda p: p.update(release="obsolete"),
                lambda p: p.update(start=32),
                lambda p: p["codes"].reverse(),
                lambda p: p["codes"].__setitem__(0, p["codes"][1]),
                lambda p: p["dates"].reverse(),
                lambda p: p["models"].reverse(),
                lambda p: p["actual"][0].pop(),
                lambda p: p["models"][0][2][0].__setitem__(0, -1),
                lambda p: p["actual"][0].__setitem__(0, None),
                lambda p: p["actual"][0].__setitem__(0, True),
            ]:
                part = json.loads(gzip.decompress(raw))
                mutation(part)
                blob = gzip.compress(json.dumps(part).encode())
                path.write_bytes(blob)
                meta["blocks"][key] = sha256(blob).hexdigest()
                meta_file.write_bytes(gzip.compress(json.dumps(meta).encode()))
                with self.assertRaises(ValueError):
                    read_history("orders", site)
            path.write_bytes(raw)
            shutil.copyfile(SITE / "periods.bin", meta_file)
            self.assertEqual(read_history("orders", site)[0].size, 39624)
