#!/usr/bin/env python3
"""Print a validated download plan from the source-pinned upstream manifest."""
import json
import re
from pathlib import Path


def plan(manifest):
    a = manifest['android']
    version = a['versionCode']
    if type(version) is not int or not 100000 <= version <= 99999999:
        raise ValueError('versionCode inválido')
    url = f'https://tracker.vendetta.rocks/tracker/download/{version}/'
    if a['url'] != url:
        raise ValueError('URL do manifesto inesperada')
    splits = a['splits']
    required = ['base', 'config.arm64_v8a', 'config.xxhdpi', 'config.en']
    names = required + (['config.pt'] if 'config.pt' in splits else [])
    for name in names:
        s = splits[name]
        h, size = s['sha256'], s['size']
        if not re.fullmatch('[a-f0-9]{64}', h) or type(size) is not int or not 0 < size <= 500_000_000:
            raise ValueError(f'Metadados inválidos: {name}')
        yield name, url + name, h, size


if __name__ == '__main__':
    root = Path(__file__).resolve().parent.parent
    for item in plan(json.loads((root / 'web/discord.json').read_text())):
        print(*item, sep='\t')
