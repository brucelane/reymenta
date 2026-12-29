"""The dark theme's avatar atlas for Cinder (2026-12-29, Dark Paca: EBM / industrial / dark wave).

assets/images/avatar-atlas.png (tools/avatars.py) -> assets/images/avatar-atlas-dark.png: each pixel's lightness
mapped black -> blood red -> pale bone, alpha kept. The same table as the phones' SVG filter #duotone-dark
(web/index.html), so an avatar looks the same on the phone and on the projector.
Run: python tools/avatars-duotone.py   (Pillow + numpy)
"""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'assets' / 'images' / 'avatar-atlas.png'
DST = ROOT / 'assets' / 'images' / 'avatar-atlas-dark.png'
# tableValues of the SVG filter: 4 stops per channel, linear in between
R = [0.02, 0.55, 0.85, 0.96]
G = [0.01, 0.04, 0.18, 0.90]
B = [0.02, 0.05, 0.10, 0.82]


def table(stops, x):
    return np.interp(x, np.linspace(0.0, 1.0, len(stops)), stops)


def main():
    im = np.asarray(Image.open(SRC).convert('RGBA')).astype(np.float32) / 255.0
    lum = im[..., 0] * 0.30 + im[..., 1] * 0.59 + im[..., 2] * 0.11
    out = np.stack([table(R, lum), table(G, lum), table(B, lum), im[..., 3]], axis=-1)
    Image.fromarray((out * 255.0 + 0.5).astype(np.uint8), 'RGBA').save(DST, optimize=True)
    print(f'{DST} ({DST.stat().st_size // 1024} KB)')


if __name__ == '__main__':
    main()
