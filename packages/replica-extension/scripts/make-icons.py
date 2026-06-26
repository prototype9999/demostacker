#!/usr/bin/env python3
"""Generate the extension toolbar icons (16/48/128) from the DemoStacker brand
mark. Source of truth is the app favicon, so the extension icon always matches
the product. Requires Pillow (`pip install Pillow`)."""

import os
from PIL import Image

HERE = os.path.dirname(__file__)
SRC = os.path.normpath(os.path.join(HERE, '..', '..', '..', 'public', 'favicon.png'))
OUT = os.path.normpath(os.path.join(HERE, '..', 'icons'))

os.makedirs(OUT, exist_ok=True)
src = Image.open(SRC).convert('RGBA')
for size in (16, 48, 128):
    src.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, f'icon-{size}.png'))
    print(f'wrote icons/icon-{size}.png')
