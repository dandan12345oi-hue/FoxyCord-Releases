#!/usr/bin/env python3
"""Prepare an offline Android ARM64 catalog from the official Sunbird assets."""

import argparse
import json
import re
import subprocess
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ASSETS = "https://assets.sunbird.tools/"
TARGETS = {"android", "mobile", "android-arm64", "android-aarch64"}
MAX_SIZE = 8 * 1024 * 1024


def fetch(path):
    return subprocess.check_output([
        "curl", "--fail", "--silent", "--show-error", "--location",
        "--proto", "=https", "--retry", "2", "--max-time", "30",
        "--max-filesize", str(MAX_SIZE), ASSETS + path,
    ])


def save_plugin(entry, metadata, directory):
    name = entry["name"]
    extension = entry.get("format", "js")
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", name) or extension not in {"js", "wasm"}:
        raise ValueError("Identificador de plugin inválido no catálogo")
    asset = f"{name}.{extension}"
    registry = "wasm_plugins" if extension == "wasm" else "plugins"
    expected_crc = metadata[registry][name]
    data = fetch("plugins/" + asset)
    if not data or len(data) > MAX_SIZE or zlib.crc32(data) != expected_crc:
        raise ValueError(f"Integridade divergente para {asset}")
    if extension == "wasm" and not data.startswith(b"\x00asm\x0d\x00\x01\x00"):
        raise ValueError(f"{asset} não é um componente WASM")
    (directory / asset).write_bytes(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Pasta de saída nova ou vazia")
    parser.add_argument("--loader", help="Versão esperada no manifesto oficial")
    args = parser.parse_args()

    metadata = json.loads(fetch("version.json"))
    if args.loader and metadata["loader"] != args.loader:
        raise ValueError(f"O catálogo oficial agora usa a versão {metadata['loader']}")
    entries = [
        entry for entry in json.loads(fetch("plugins/index.json"))
        if not entry.get("platform") or TARGETS.intersection(entry["platform"])
    ]

    args.directory.mkdir(parents=True, exist_ok=True)
    if any(args.directory.iterdir()):
        raise ValueError("Use uma pasta vazia para evitar misturar versões")
    with ThreadPoolExecutor(max_workers=8) as pool:
        for _ in pool.map(lambda entry: save_plugin(entry, metadata, args.directory), entries):
            pass
    (args.directory / "index.json").write_text(json.dumps(entries, ensure_ascii=False), encoding="utf-8")
    print(f"Catálogo {metadata['loader']} com {len(entries)} plugins conferidos")


if __name__ == "__main__":
    main()
