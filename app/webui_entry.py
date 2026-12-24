from __future__ import annotations

import argparse
import json
import secrets
import sys
import threading
from pathlib import Path

import webview
from webview.dom import DOMEventHandler
from flask import Flask, abort, jsonify, request, send_file, send_from_directory
from PIL import Image
from waitress import create_server

from image_core import TierSettings, export_images
from product_info import APP_AUTHOR, APP_DISPLAY_NAME, APP_VERSION, APP_VERSION_LABEL

ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))
WEB = ROOT / "web"


def dropped_paths(event) -> list[str]:
    files = (event or {}).get("dataTransfer", {}).get("files", [])
    return [
        item["pywebviewFullPath"]
        for item in files
        if isinstance(item, dict) and item.get("pywebviewFullPath")
    ]


def drop_event_handler(callback) -> DOMEventHandler:
    return DOMEventHandler(callback, prevent_default=True, stop_propagation=True)


def configure_webview() -> None:
    webview.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = False


class Api:
    def __init__(self) -> None:
        self._files: dict[int, Path] = {}
        self._next_index = 0
        self._files_lock = threading.Lock()

    def remove_file(self, index: int) -> bool:
        with self._files_lock:
            self._files.pop(index, None)
        return True

    def source_path(self, index: int) -> Path | None:
        with self._files_lock:
            return self._files.get(index)

    def choose_images(self):
        result = webview.windows[0].create_file_dialog(
            webview.FileDialog.OPEN, allow_multiple=True,
            file_types=("图片 (*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.tif;*.tiff)",)
        )
        return self.add_files(result or [])

    def choose_folder(self):
        result = webview.windows[0].create_file_dialog(webview.FileDialog.FOLDER)
        return self.add_files(result or [])

    def add_files(self, values):
        supported = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"}
        added = []
        candidates = []
        for raw in values or []:
            if not isinstance(raw, (str, bytes)) or not raw:
                continue
            path = Path(raw)
            if path.is_dir():
                candidates.extend(item for item in path.rglob("*") if item.is_file())
            else:
                candidates.append(path)
        with self._files_lock:
            for path in candidates:
                if path.suffix.lower() not in supported or path in self._files.values() or not path.is_file():
                    continue
                try:
                    with Image.open(path) as image:
                        width, height = image.size
                except OSError:
                    continue
                index = self._next_index
                self._next_index += 1
                self._files[index] = path
                added.append({"index": index, "name": path.name, "path": str(path),
                              "width": width, "height": height, "url": f"/source/{index}"})
        return added

    def export_all(self, payload):
        try:
            with self._files_lock:
                indices = payload.get("indices", self._files)
                paths = [self._files[int(i)] for i in indices]
            tier_fields = {"width", "height", "margin", "zoom", "offset_x", "offset_y"}
            tiers = [TierSettings(**{key: value for key, value in tier.items() if key in tier_fields})
                     for tier in payload["tiers"]]
            outputs = export_images(paths, tiers, payload["folder"], payload["template"], payload["format"])
            return {"ok": True, "count": len(outputs), "folder": str(outputs[0].parent)}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def open_folder(self, path):
        import os
        os.startfile(path)
        return True


def make_app(session_id: str, ready: threading.Event, api: Api) -> Flask:
    app = Flask(__name__, static_folder=str(WEB), static_url_path="")

    @app.get("/")
    def index():
        return send_from_directory(WEB, "index.html")

    @app.get("/health")
    def health():
        return jsonify(ok=True, sessionId=session_id)

    @app.get("/ready")
    def status():
        return jsonify(ready=ready.is_set(), sessionId=session_id)

    @app.get("/app-config")
    def app_config():
        return jsonify(displayName=APP_DISPLAY_NAME, version=APP_VERSION,
                       versionLabel=APP_VERSION_LABEL, author=APP_AUTHOR)

    @app.post("/first-frame")
    def first_frame():
        if request.json and request.json.get("sessionId") == session_id:
            ready.set()
        return jsonify(ok=True, sessionId=session_id)

    @app.get("/source/<int:index>")
    def source_image(index: int):
        path = api.source_path(index)
        if path is None:
            abort(404)
        return send_file(path)

    @app.errorhandler(404)
    def page_fallback(error):
        if request.method == "GET" and not request.path.startswith(("/source/", "/health", "/ready")):
            return send_from_directory(WEB, "index.html")
        return error

    return app


def main() -> None:
    configure_webview()
    parser = argparse.ArgumentParser()
    parser.add_argument("--session-id", default=secrets.token_hex(16))
    parser.add_argument("--port-file")
    args = parser.parse_args()
    ready = threading.Event()
    api = Api()
    flask_app = make_app(args.session_id, ready, api)
    server = create_server(flask_app, host="127.0.0.1", port=0, threads=4)
    port = server.effective_port
    if args.port_file:
        Path(args.port_file).write_text(json.dumps({"port": port, "sessionId": args.session_id}), encoding="utf-8")
    threading.Thread(target=server.run, daemon=True).start()
    window = webview.create_window(f"{APP_DISPLAY_NAME} {APP_VERSION_LABEL}", f"http://127.0.0.1:{port}/index.html?session={args.session_id}",
                                   js_api=api, width=1360, height=860, min_size=(980, 680),
                                   background_color="#F4F6F8")

    def bind_native_drop():
        body = window.dom.body

        def on_drop(event):
            paths = dropped_paths(event)
            if not paths:
                window.evaluate_js("window.nativeDropFailed && window.nativeDropFailed()")
                return
            added = api.add_files(paths)
            window.evaluate_js(f"window.acceptNativeDrop({json.dumps(added, ensure_ascii=False)})")

        body.events.drop += drop_event_handler(on_drop)

    window.events.loaded += bind_native_drop
    webview.start(debug=False)
    server.close()


if __name__ == "__main__":
    main()
