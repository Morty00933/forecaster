import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier

from fastapi.testclient import TestClient

from review.api import create_app


class PlanTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "test.sqlite"
        self.client = TestClient(create_app(self.path))
        self.url = "/api/plans/P1001"
        self.change = {"units": 0, "version": 0, "reason": "Магазин закрыт"}

    def test_conflict_and_restart(self):
        self.assertEqual(len(self.client.get("/api/products").json()), 762)
        original = self.client.get(self.url).json()
        self.assertEqual(original["week"], "2024-12-30")
        self.assertGreater(original["base"], 0)

        gate = Barrier(2, timeout=10)
        changes = [self.change, dict(self.change, units=56, reason="Промо")]

        def submit(update):
            with TestClient(create_app(self.path)) as tab:
                self.assertEqual(tab.get(self.url).json()["version"], 0)
                gate.wait()
                return tab.put(self.url, json=update).status_code

        with ThreadPoolExecutor(2) as pool:
            statuses = list(pool.map(submit, changes))
            self.assertEqual(sorted(statuses), [200, 409])
        winner = changes[statuses.index(200)]
        restored = TestClient(create_app(self.path)).get(self.url).json()
        self.assertEqual(restored["units"], winner["units"])
        self.assertEqual(restored["version"], 1)
        self.assertEqual(restored["base"], original["base"])
        self.assertEqual(len(restored["history"]), 1)
        self.assertEqual(restored["history"][0]["reason"], winner["reason"])
        self.assertEqual(self.client.get("/api/plans/P1002").json()["version"], 0)

    def test_history_during_edits(self):
        for i in range(23):
            change = dict(self.change, version=i, units=i)
            self.assertEqual(self.client.put(self.url, json=change).status_code, 200)
        page = self.client.get(self.url).json()["history"]
        self.assertEqual(len(page), 20)
        change = dict(self.change, version=23, units=23)
        self.assertEqual(self.client.put(self.url, json=change).status_code, 200)
        url = self.url + "/history?before="
        older = self.client.get(url + str(page[-1]["version"])).json()
        self.assertEqual([x["version"] for x in page + older], list(range(23, 0, -1)))
        self.assertEqual(self.client.get(url + "1").json(), [])
        for bad in ("0", str(2**63)):
            self.assertEqual(self.client.get(url + bad).status_code, 422)
        self.assertEqual(
            self.client.get(url.replace("P1001", "unknown") + "4").status_code, 404
        )

    def test_invalid(self):
        for bad in [
            {"units": -1},
            {"units": True},
            {"units": 0.25},
            {"units": 1_000_001},
            {"units": None},
            {"reason": ""},
            {"reason": "а" * 181},
            {"units": self.client.get(self.url).json()["units"]},
            {"reason": "  "},
            {"version": -1},
        ]:
            self.assertEqual(
                self.client.put(self.url, json=self.change | bad).status_code, 422
            )
        self.assertEqual(
            self.client.put("/api/plans/invalid", json=self.change).status_code, 404
        )
        self.assertEqual(self.client.get(self.url).json()["history"], [])
        self.assertEqual(self.client.get("/api/plans/invalid").status_code, 404)
        self.assertEqual(self.client.put(self.url, json=self.change).json()["units"], 0)
