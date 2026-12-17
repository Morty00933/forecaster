import argparse
import gzip
import json
from datetime import UTC, date, datetime
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from .cases import Studio
from .experiments import experiment
from .lab import report
from .workspace import build_workspace

TASKS = [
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
]


def serve(model, host):
    root = Path(__file__).parent

    @lru_cache(maxsize=1)
    def workspace(today):
        return gzip.compress(
            json.dumps(build_workspace(model, today), separators=(",", ":")).encode(),
            compresslevel=2,
        )

    assets = {
        url: ((root / name).read_bytes(), mime)
        for url, name, mime in [
            ("/", "home.html", "text/html"),
            ("/style.css", "style.css", "text/css"),
            ("/supply.js", "supply.js", "text/javascript"),
            ("/lab.js", "lab.js", "text/javascript"),
            ("/experiments.js", "experiments.js", "text/javascript"),
            ("/model-lab.js", "model-lab.js", "text/javascript"),
            ("/catalogue.js", "catalogue.js", "text/javascript"),
            ("/app.js", "app.js", "text/javascript"),
            ("/tools.js", "tools.js", "text/javascript"),
            ("/operations.js", "operations.js", "text/javascript"),
            ("/camera.png", "camera.png", "image/png"),
        ]
    }

    class Site(BaseHTTPRequestHandler):
        def do_GET(self):
            try:
                url = urlsplit(self.path)
                if url.path == "/workspace":
                    query = parse_qs(url.query, max_num_fields=1)
                    today = (
                        date.fromisoformat(query["today"][0])
                        if "today" in query
                        else datetime.now(UTC).date()
                    )
                    if abs((today - datetime.now(UTC).date()).days) > 1:
                        raise ValueError()
                    body, mime = workspace(today), "application/json"
                elif url.path in assets:
                    body, mime = assets[url.path]
                else:
                    if url.path == "/experiment":
                        q = parse_qs(url.query, max_num_fields=4, strict_parsing=True)
                        if set(q) != {"target", "when", "id", "today"}:
                            raise ValueError()
                        today = date.fromisoformat(q["today"][0])
                        if abs((today - datetime.now(UTC).date()).days) > 1:
                            raise ValueError()
                        result = experiment(
                            model, today, q["target"][0], q["when"][0], int(q["id"][0])
                        )
                    elif url.path in ("/lab", "/lab-panel"):
                        query = parse_qs(
                            url.query,
                            max_num_fields=4,
                            keep_blank_values=True,
                            strict_parsing=True,
                        )
                        if set(query) != {"today", "target", "when", "ids"} or any(
                            len(v) != 1 for v in query.values()
                        ):
                            raise ValueError()
                        params = {k: v[0] for k, v in query.items()}
                        today = date.fromisoformat(params.pop("today"))
                        if abs((today - datetime.now(UTC).date()).days) > 1:
                            raise ValueError()
                        result = report(
                            model, today, **params, detail=url.path == "/lab-panel"
                        )
                    elif url.path == "/catalog":
                        result = model.items
                    elif url.path == "/view":
                        options = parse_qs(url.query, max_num_fields=6)
                        if set(options) - {
                            "period",
                            "group",
                            "kind",
                            "code",
                            "scope",
                        } or any(len(v) != 1 for v in options.values()):
                            raise ValueError()
                        params = {k: v[0] for k, v in options.items()}
                        params["period"] = int(params.get("period", 14))
                        result = model.report(**params)
                    elif url.path.startswith("/case/") and url.path[6:] in TASKS:
                        result = model.example(url.path[6:])
                    else:
                        self.send_error(404)
                        return
                    body = json.dumps(
                        result, ensure_ascii=False, allow_nan=False
                    ).encode()
                    mime = "application/json"
                    if url.path == "/lab-panel":
                        body = gzip.compress(body, compresslevel=2)
            except ValueError:
                self.send_error(400)
                return
            self.send_response(200)
            self.send_header(
                "Content-Type",
                mime if mime == "image/png" else mime + "; charset=utf-8",
            )
            if url.path in ("/workspace", "/lab-panel"):
                self.send_header("Content-Encoding", "gzip")
            self.send_header("Content-Length", str(len(body)))
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
            )
            self.end_headers()
            self.wfile.write(body)

    with ThreadingHTTPServer((host, 8787), Site) as http:
        print("http://127.0.0.1:8787/", flush=True)
        http.serve_forever()


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("task", choices=["web", *TASKS])
    cli.add_argument("--listen", default="127.0.0.1")
    args = cli.parse_args()
    studio = Studio()
    if args.task == "web":
        serve(studio, args.listen)
    else:
        print(
            json.dumps(studio.example(args.task), ensure_ascii=False, allow_nan=False)
        )
