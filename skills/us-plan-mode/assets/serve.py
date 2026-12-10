#!/usr/bin/env python3
"""Local HTTP server for browser-viewing a plan-mode plan folder."""

import argparse
import hashlib
import json
import signal
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import urlparse

VIEWER_DIR = Path(__file__).resolve().parent / "viewer"
BUNDLE_PATH = VIEWER_DIR / "dist" / "index.html"
REBUILD_HINT = f"Viewer bundle missing. Run once: cd {VIEWER_DIR} && pnpm install && pnpm build"
VERSION_DIGEST_LENGTH = 12
SERVER_HOST = "localhost"
STABLE_PORT_RANGE_START = 20000
STABLE_PORT_RANGE_SIZE = 10000
ANY_FREE_PORT = 0
LOOPBACK_HOSTNAMES = ("localhost", "127.0.0.1")


def _plan_markdown_files(plan_dir: Path) -> list[Path]:
    return sorted(
        path
        for path in plan_dir.rglob("*.md")
        if path.is_file() and path.resolve().is_relative_to(plan_dir)
    )


def plan_version(plan_dir: Path) -> str:
    digest = hashlib.sha1()
    for path in _plan_markdown_files(plan_dir):
        try:
            stat = path.stat()
        except OSError:
            continue
        digest.update(f"{path.relative_to(plan_dir).as_posix()}:{stat.st_mtime_ns}:{stat.st_size}\n".encode())
    return digest.hexdigest()[:VERSION_DIGEST_LENGTH]


def _read_plan_files(plan_dir: Path) -> dict[str, str]:
    files: dict[str, str] = {}
    for path in _plan_markdown_files(plan_dir):
        try:
            files[path.relative_to(plan_dir).as_posix()] = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
    return files


def collect_plan(plan_dir: Path) -> dict:
    version_before_read = plan_version(plan_dir)
    return {"path": str(plan_dir), "version": version_before_read, "files": _read_plan_files(plan_dir)}


def read_bundle() -> str:
    if not BUNDLE_PATH.is_file():
        print(REBUILD_HINT)
        raise SystemExit(1)
    return BUNDLE_PATH.read_text(encoding="utf-8")


def resolve_plan_dir(raw_path: str) -> Path:
    plan_dir = Path(raw_path).expanduser().resolve()
    if not plan_dir.is_dir():
        print(f"Plan folder not found: {plan_dir}")
        raise SystemExit(1)
    return plan_dir


def _raise_shutdown(signum, frame) -> None:
    raise SystemExit(0)


def _stable_port(plan_dir: Path) -> int:
    path_hash = int(hashlib.sha1(str(plan_dir).encode()).hexdigest(), 16)
    return STABLE_PORT_RANGE_START + path_hash % STABLE_PORT_RANGE_SIZE


class PlanRequestHandler(BaseHTTPRequestHandler):
    plan_dir: Path
    bundle_html: str
    allowed_hosts: frozenset[str]

    def do_GET(self) -> None:
        is_loopback_host = self.headers.get("Host") in self.allowed_hosts
        if not is_loopback_host:
            self.send_error(403)
            return
        parsed = urlparse(self.path)
        if parsed.path == "/":
            self._send_html(self.bundle_html)
        elif parsed.path == "/api/plan":
            self._send_json(collect_plan(self.plan_dir))
        elif parsed.path == "/api/version":
            self._send_json({"version": plan_version(self.plan_dir)})
        else:
            self.send_error(404)

    def _send_html(self, html: str) -> None:
        self._send_body(html.encode("utf-8"), "text/html; charset=utf-8")

    def _send_json(self, payload) -> None:
        self._send_body(json.dumps(payload).encode("utf-8"), "application/json")

    def _send_body(self, body: bytes, content_type: str) -> None:
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args) -> None:
        pass


def _bind_server(plan_dir: Path) -> HTTPServer:
    try:
        return HTTPServer((SERVER_HOST, _stable_port(plan_dir)), PlanRequestHandler)
    except OSError:
        return HTTPServer((SERVER_HOST, ANY_FREE_PORT), PlanRequestHandler)


def serve(plan_dir: Path) -> None:
    PlanRequestHandler.plan_dir = plan_dir
    PlanRequestHandler.bundle_html = read_bundle()

    server = _bind_server(plan_dir)
    port = server.server_address[1]
    PlanRequestHandler.allowed_hosts = frozenset(f"{hostname}:{port}" for hostname in LOOPBACK_HOSTNAMES)
    print(f"Serving plan at http://{SERVER_HOST}:{port}", flush=True)

    signal.signal(signal.SIGINT, _raise_shutdown)
    signal.signal(signal.SIGTERM, _raise_shutdown)

    try:
        server.serve_forever()
    except (KeyboardInterrupt, SystemExit):
        pass
    finally:
        server.server_close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve a plan folder for browser viewing.")
    parser.add_argument("plan_folder")
    args = parser.parse_args()

    serve(resolve_plan_dir(args.plan_folder))


if __name__ == "__main__":
    main()
