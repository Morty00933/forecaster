"""Локальная проверка правок на первой неделе исторического прогноза."""

import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from bakery.market import CUT, catalog, series, stamps, yearly

ROOT = Path(__file__).parent
WEEK = stamps(CUT, 1, 7)[0]
BASE = {
    item["code"]: {"label": item["label"], "base": round(float(value))}
    for item, value in zip(catalog(), yearly(series()[0][:, :CUT])[:, 0], strict=True)
}


class Change(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", str_strip_whitespace=True)
    version: int = Field(ge=0)
    units: int = Field(ge=0, le=1_000_000)
    reason: str = Field(min_length=1, max_length=180)


def create_app(path: Path) -> FastAPI:
    app = FastAPI(title="Forecaster | Проверка плана")
    with closing(sqlite3.connect(path)) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS changes (
            sku TEXT, week TEXT, version INTEGER, units INTEGER NOT NULL,
            reason TEXT NOT NULL, recorded TEXT NOT NULL,
            PRIMARY KEY (sku,week,version))""")

    @app.get("/api/products")
    def products():
        return [{"sku": k, **v} for k, v in BASE.items()]

    def read(db, sku):
        if sku not in BASE:
            raise HTTPException(404, "Товар не найден")
        rows = db.execute(
            """SELECT version, units, reason, recorded FROM changes
                           WHERE sku=? AND week=? ORDER BY version DESC LIMIT 20""",
            (sku, WEEK),
        )
        history = [dict(row) for row in rows]
        return dict(
            BASE[sku],
            sku=sku,
            week=WEEK,
            history=history,
            units=history[0]["units"] if history else BASE[sku]["base"],
            version=history[0]["version"] if history else 0,
        )

    @app.get("/api/plans/{sku}")
    def plan(sku: str):
        with closing(sqlite3.connect(path)) as db:
            db.row_factory = sqlite3.Row
            return read(db, sku)

    @app.get("/api/plans/{sku}/history")
    def history(sku: str, before: int = Query(gt=0, le=2**63 - 1)):
        if sku not in BASE:
            raise HTTPException(404, "Товар не найден")
        with closing(sqlite3.connect(path)) as db:
            db.row_factory = sqlite3.Row
            rows = db.execute(
                """SELECT version, units, reason, recorded FROM changes
                   WHERE sku=? AND week=? AND version<?
                   ORDER BY version DESC LIMIT 20""",
                (sku, WEEK, before),
            )
            return [dict(row) for row in rows]

    @app.put("/api/plans/{sku}")
    def update(sku: str, change: Change):
        with closing(sqlite3.connect(path)) as db, db:
            db.row_factory = sqlite3.Row
            db.execute("BEGIN IMMEDIATE")
            current = read(db, sku)
            if current["version"] != change.version:
                raise HTTPException(
                    409, "План уже изменён. Обновите данные и сравните значения."
                )
            if change.units == current["units"]:
                raise HTTPException(422, "Объём не изменился")
            db.execute(
                "INSERT INTO changes VALUES (?,?,?,?,?,?)",
                (
                    sku,
                    WEEK,
                    change.version + 1,
                    change.units,
                    change.reason,
                    datetime.now(timezone.utc).isoformat(),
                ),
            )
            return read(db, sku)

    app.mount("/", StaticFiles(directory=ROOT / "public", html=True))
    return app


def local():
    return create_app(ROOT / "plans.sqlite")
