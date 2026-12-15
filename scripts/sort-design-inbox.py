"""
Sorts the generated illustrations dropped in docs/design/inbox/ into the app:
src/renderer/src/assets/illustrations/<name>.webp, with the names the inbox's
README.md gives. Run it again whenever new images are added:

    python scripts/sort-design-inbox.py

What it does:

1. A sheet (SHEETS below, the same table as the README's "Sheet files") is cut
   into its six icons, in the README's order: top row left to right, then the
   bottom row. Each icon is cropped to its visible pixels and centred on a
   SIZE x SIZE square with even padding.
2. A single file named like a README row (calendar.png, set-milling.png …) is
   used as it is, cropped and centred the same way, and replaces that icon from
   its sheet, also on a later run that brings the sheet again.
   glass-bg is a background, not an icon: 2560 px wide, under 400 KB.
3. A white or checkerboard background (an image with no transparency) is cut
   out from the corners. Faint alpha noise is made fully transparent.
4. Any "$" becomes "€": the "$" badge of empty-invoices is repainted with its own
   teal gradient and the "€" of the set-invoices badge (the same style), scaled
   to fit, same size and place, the white ring kept.
5. References with baked-in text and cards (icons.png, calendar1.png) go to
   docs/design/2026-look/overview-v2/ and are not used in the app. Every
   processed original goes to docs/design/2026-look/inbox-sources/. Only README.md
   stays in the inbox.

At the end it prints which README names exist in the app and which are missing.
Needs Pillow and numpy (`pip install pillow numpy`).
"""
import re
import shutil
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
INBOX = ROOT / 'docs' / 'design' / 'inbox'
OUT = ROOT / 'src' / 'renderer' / 'src' / 'assets' / 'illustrations'
REFS = ROOT / 'docs' / 'design' / '2026-look' / 'overview-v2'
SOURCES = ROOT / 'docs' / 'design' / '2026-look' / 'inbox-sources'

SIZE = 256          # 2x of display up to 128 px (the README: shown at 48 px or larger)
PAD = 0.08          # even padding on each side, as a share of the square
NOISE = 6           # alpha at or below this is generation noise
LIMIT = 150_000     # bytes per icon
BG_LIMIT = 400_000  # bytes for glass-bg

SHEETS = {
    'icons_wob.png': ['empty-jobs', 'empty-orders', 'empty-invoices', 'empty-stock', 'empty-patients', 'empty-chat'],
    'sheet-empty-2.png': ['empty-search', 'empty-notifications', 'empty-free-steps', 'empty-requests', 'empty-files', 'empty-visits'],
    'sheet-settings-1.png': ['set-clinic', 'set-team', 'set-licence', 'set-calendar', 'set-look', 'set-notifications'],
    'sheet-settings-2.png': ['set-worktypes', 'set-stages', 'set-case', 'set-materials', 'set-printer', 'set-milling'],
    'sheet-settings-3.png': ['set-invoices', 'set-payrates', 'set-stats', 'set-data', 'set-security', 'set-network'],
    'sheet-status.png': ['state-success', 'state-offline', 'state-update', 'state-locked', 'state-error', 'state-welcome'],
}
REFERENCES = ['icons.png', 'calendar1.png']
# Where a "$" badge sits on a sheet (its rough centre); it becomes a "€" badge.
DOLLAR_BADGES = {'icons_wob.png': [(1344, 418)]}
# The "€" badge whose glyph is copied: set-invoices, top left on sheet-settings-3.
EURO_FROM = ('sheet-settings-3.png', (372, 387))


def readme_names():
    text = (INBOX / 'README.md').read_text(encoding='utf-8')
    return [m for m in re.findall(r'^\| ([a-z0-9-]+) \|', text, re.M)]


def load(path):
    a = np.array(Image.open(path).convert('RGBA'))
    a[a[..., 3] <= NOISE] = 0
    return a


def cut_background(a):
    """An image without transparency: the white or checkerboard background, cut out from the corners."""
    if (a[..., 3] > 250).mean() < 0.97:
        return a, False
    h, w = a.shape[:2]
    rgb = a[..., :3].astype(int)
    light = (rgb.min(axis=2) > 200) & (rgb.max(axis=2) - rgb.min(axis=2) < 14)
    seen = np.zeros((h, w), bool)
    q = deque([(0, 0), (0, w - 1), (h - 1, 0), (h - 1, w - 1)])
    while q:
        y, x = q.popleft()
        if 0 <= y < h and 0 <= x < w and not seen[y, x] and light[y, x]:
            seen[y, x] = True
            q.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
    a = a.copy()
    a[seen, 3] = 0
    return a, True


def centred(a, name):
    ys, xs = np.nonzero(a[..., 3] > 24)
    if not len(ys):
        raise SystemExit(f'{name}: nothing visible')
    crop = Image.fromarray(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    s = round(SIZE * (1 - 2 * PAD)) / max(crop.size)
    crop = crop.resize((max(1, round(crop.width * s)), max(1, round(crop.height * s))), Image.LANCZOS)
    square = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    square.alpha_composite(crop, ((SIZE - crop.width) // 2, (SIZE - crop.height) // 2))
    return square


def save(img, name, limit=LIMIT):
    path = OUT / f'{name}.webp'
    for q in (90, 85, 80, 72, 64, 56):
        img.save(path, 'WEBP', quality=q, alpha_quality=95, method=6)
        if path.stat().st_size < limit:
            return path.stat().st_size
    raise SystemExit(f'{name}: still over {limit} bytes')


# ─── "$" badge to "€" ─────────────────────────────────────────────────────────

def teal(a):
    return (a[..., 3] > 200) & (a[..., 0].astype(int) < 110) & (a[..., 1].astype(int) > 150)


def find_disc(a, cx, cy):
    """Centre and inner radius of a badge's teal disc, from scans through its centre."""
    t = teal(a)
    for _ in range(4):
        row = np.nonzero(t[int(round(cy)), int(cx) - 110:int(cx) + 110])[0] + int(cx) - 110
        col = np.nonzero(t[int(cy) - 110:int(cy) + 110, int(round(cx))])[0] + int(cy) - 110
        cx, cy = (row.min() + row.max()) / 2, (col.min() + col.max()) / 2
    return cx, cy, ((row.max() - row.min()) + (col.max() - col.min())) / 4


def gradient(a, cx, cy, r):
    """The badge's teal as a colour plane (least squares over its teal pixels)."""
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    m = ((xx - cx) ** 2 + (yy - cy) ** 2 < (r - 3) ** 2) & teal(a)
    X = np.stack([np.ones(m.sum()), xx[m] - cx, yy[m] - cy], 1)
    coef = [np.linalg.lstsq(X, a[..., c][m].astype(float), rcond=None)[0] for c in range(3)]
    return lambda xx, yy: np.stack([k[0] + k[1] * (xx - cx) + k[2] * (yy - cy) for k in coef], -1)


def euro_glyph(a, at):
    """The white "€" of a € badge, as an alpha mask in the square around its disc."""
    cx, cy, r = find_disc(a, *at)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    base = gradient(a, cx, cy, r)(xx, yy)[..., 0]
    white = np.clip((a[..., 0] - base) / (250 - base), 0, 1)
    white[(xx - cx) ** 2 + (yy - cy) ** 2 >= (r - 6) ** 2] = 0
    x0, y0 = int(cx - r), int(cy - r)
    return Image.fromarray((white[y0:y0 + int(2 * r), x0:x0 + int(2 * r)] * 255).astype(np.uint8), 'L')


def dollar_to_euro(a, at, glyph):
    cx, cy, r = find_disc(a, *at)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    k = np.clip((r - 4 - d) / 3, 0, 1)[..., None]   # feathered into the teal before the ring
    out = a.astype(float)
    out[..., :3] = out[..., :3] * (1 - k) + gradient(a, cx, cy, r)(xx, yy) * k
    g = glyph.resize((int(round(2 * r)),) * 2, Image.LANCZOS)
    gm = np.zeros((h, w))
    x0, y0 = int(round(cx - r)), int(round(cy - r))
    gm[y0:y0 + g.height, x0:x0 + g.width] = np.array(g) / 255
    out[..., :3] = out[..., :3] * (1 - gm[..., None]) + 255 * gm[..., None]
    print(f'  "$" badge at ({cx:.0f}, {cy:.0f}) repainted as "€"')
    return np.clip(out, 0, 255).astype(np.uint8)


def find_source(name):
    for folder in (INBOX, SOURCES):
        if (folder / name).exists():
            return folder / name
    return None


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    names = readme_names()
    files = sorted(p.name for p in INBOX.iterdir() if p.is_file() and p.name != 'README.md')
    singles = {Path(f).stem: f for f in files if Path(f).stem in names}
    # a single kept from an earlier run still wins over its sheet
    kept = {p.stem for p in SOURCES.glob('*.png') if p.stem in names} if SOURCES.exists() else set()
    unknown = [f for f in files if f not in SHEETS and f not in REFERENCES and Path(f).stem not in names]
    done = []

    for sheet, icons in SHEETS.items():
        if sheet not in files:
            continue
        print(sheet)
        a, cut = cut_background(load(INBOX / sheet))
        for at in DOLLAR_BADGES.get(sheet, []):
            src = find_source(EURO_FROM[0])
            if src is None:
                raise SystemExit(f'{sheet} has a "$" badge: the "€" comes from {EURO_FROM[0]}, which is not here')
            a = dollar_to_euro(a, at, euro_glyph(load(src), EURO_FROM[1]))
        h, w = a.shape[:2]
        for i, name in enumerate(icons):
            if name in singles or name in kept:
                print(f'  {name}: its own file is used instead')
                continue
            row, col = divmod(i, 3)
            cell = a[row * h // 2:(row + 1) * h // 2, col * w // 3:(col + 1) * w // 3]
            seen = cell[..., 3] > 24
            if seen[0].any() or seen[-1].any() or seen[:, 0].any() or seen[:, -1].any():
                print(f'  {name}: WARNING, the icon touches its cell edge (check the sheet)')
            done.append((name, save(centred(cell, name), name), sheet + (', background cut out' if cut else '')))

    for name, f in singles.items():
        if name == 'glass-bg':
            img = Image.open(INBOX / f).convert('RGB')
            img = img.resize((2560, round(img.height * 2560 / img.width)), Image.LANCZOS)
            done.append((name, save(img, name, BG_LIMIT), f))
            continue
        a, cut = cut_background(load(INBOX / f))
        done.append((name, save(centred(a, name), name), f + (', background cut out' if cut else '')))

    for name, size, src in sorted(done):
        print(f'{name:22} {size / 1024:6.1f} KB  from {src}')

    REFS.mkdir(parents=True, exist_ok=True)
    SOURCES.mkdir(parents=True, exist_ok=True)
    for f in files:
        if f in unknown:
            continue
        shutil.move(str(INBOX / f), str((REFS if f in REFERENCES else SOURCES) / f))
        print(f'moved {f} to {"references" if f in REFERENCES else "inbox-sources"}')

    have = {p.stem for p in OUT.glob('*.webp')}
    print(f'\nREADME names in the app: {sum(n in have for n in names)} of {len(names)}')
    print('missing:', ', '.join(n for n in names if n not in have) or 'none')
    if unknown:
        print('left in the inbox, matching no README row:', ', '.join(unknown))


if __name__ == '__main__':
    main()
