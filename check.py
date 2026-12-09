"""Запуск учебных сценариев по одному с проверкой очистки."""

import json
import os
import shutil
import subprocess
from pathlib import Path


def call(*args):
    return subprocess.check_output(["docker", *args], encoding="utf-8").strip()


if __name__ == "__main__":
    for job in [
        "daily",
        "year",
        "review",
        "campaign",
        "rules",
        "partners",
        "dispatch",
        "batches",
        "climate",
        "safety",
        "tests",
    ]:
        if shutil.disk_usage(Path.cwd()).free < 3 * 1024**3:
            raise SystemExit("Осталось менее 3 ГиБ")
        tag = f"crumb-{os.getpid()}-{job}"
        command = (
            ["-m", "unittest", "discover", "-s", "tests"]
            if job == "tests"
            else ["-m", "bakery", job]
        )
        data = call(
            "run",
            "--rm",
            "--network=none",
            "--read-only",
            "--tmpfs=/tmp:rw,noexec,nosuid,size=64m,mode=1777",
            "--name",
            tag,
            "forecaster:portfolio",
            "python",
            *command,
        )
        if job != "tests" and not json.loads(data):
            raise RuntimeError(job)
        if call("ps", "-aq", "--filter", f"name=^/{tag}$"):
            raise RuntimeError("Остался контейнер " + tag)
        print(job, "OK", flush=True)
