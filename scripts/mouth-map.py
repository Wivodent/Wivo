"""
The mouth map's artwork (Add Job's tooth chart, docs/ADD-JOB-PLAN.md): cuts the
designer's PNGs in docs/design/ into the app's assets.

    python scripts/mouth-map.py            (Pillow + numpy; docs/design/ is not in git)

Out, in src/renderer/src/assets/mouthmap/:
  28/gum@1x.png, 28/gum@2x.png, 28/<fdi>@1x.png, 28/<fdi>@2x.png   28 teeth, no wisdom teeth
  32/…                                                            32 teeth
  layout.json                                                     where everything goes

Two layouts, as Settings -> Case setup -> Tooth chart offers them:
  28  Mouthmap_gum1416.png + Mouthmap_teeth1416.png: 14 per arch, they match.
  32  Mouthmap_gum1616.png (1246 x 1262: centred on the 1254 canvas, offset 4, -4)
      + the upper arch of Mouthmap_teeth1616.png. Its LOWER arch is not used: it
      has six incisor-shaped teeth at the front and two molars a side. The lower
      32 is built here from the single teeth of Mouthmap_teeth_separate1416.png
      (rows: 18->11, 21->28, 48->41, 31->38, checked against the shapes),
      each scaled and turned to the gum's socket.

The artwork came with a white background taken out roughly: many pixels with
alpha 1-60 (specks around everything) and edge pixels still mixed with white.
Cleaning: alpha below 60 is 0, only the large shapes are kept, and the colour
of every edge pixel is taken from the opaque enamel / gum next to it, so no
light halo shows on a dark page.

Each tooth is cut from its arch image where it meets its neighbours: the
darkest point (the contact) on the line between the two teeth's centres, cut
square to that line. Tooth centres are given below by hand (read off the
artwork once; the image's teeth touch, so they cannot be told apart by shape).
"""
import json
import math
import os
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs', 'design')
OUT = os.path.join(ROOT, 'src', 'renderer', 'src', 'assets', 'mouthmap')
CANVAS = 1254

UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]
WISDOM = {18, 28, 38, 48}

# Tooth centres on the 1254 canvas, read off the artwork (see the header).
CENTRES_28 = {
    17: (300, 533), 16: (330, 419), 15: (355, 318), 14: (386, 243), 13: (433, 172), 12: (499, 129), 11: (580, 110),
    21: (675, 110), 22: (755, 132), 23: (820, 173), 24: (867, 243), 25: (897, 318), 26: (923, 418), 27: (952, 533),
    47: (311, 718), 46: (336, 834), 45: (375, 932), 44: (410, 1011), 43: (459, 1082), 42: (521, 1117), 41: (590, 1129),
    31: (660, 1129), 32: (730, 1118), 33: (793, 1083), 34: (842, 1012), 35: (877, 933), 36: (915, 835), 37: (940, 718),
}
CENTRES_32_UPPER = {
    18: (285, 557), 17: (300, 466), 16: (323, 377), 15: (350, 292), 14: (382, 224), 13: (427, 162), 12: (491, 118), 11: (578, 95),
    21: (678, 95), 22: (762, 118), 23: (828, 163), 24: (870, 224), 25: (904, 292), 26: (931, 377), 27: (955, 466), 28: (971, 557),
}
# The 32 gum's lower sockets, in arch order 48 -> 41, 31 -> 38.
SOCKETS_32_LOWER = [
    (295, 700), (320, 805), (350, 900), (385, 980), (425, 1045), (470, 1090), (525, 1120), (592, 1130),
    (662, 1130), (727, 1120), (780, 1090), (825, 1045), (865, 980), (890, 900), (930, 805), (955, 700),
]
GUM_32_OFFSET = (4, -4)
ARCH_SPLIT = 635
# The map's margin round the artwork (for the numbers).
PAD = 48


# ── Cleaning ────────────────────────────────────────────────────────────────

def label(mask):
    """Connected parts of a boolean mask (4-neighbour): (labels, sizes)."""
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    sizes = []
    ys, xs = np.nonzero(mask)
    n = 0
    for y0, x0 in zip(ys, xs):
        if lab[y0, x0]:
            continue
        n += 1
        q = deque([(y0, x0)])
        lab[y0, x0] = n
        cnt = 0
        while q:
            y, x = q.popleft()
            cnt += 1
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                yy, xx = y + dy, x + dx
                if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not lab[yy, xx]:
                    lab[yy, xx] = n
                    q.append((yy, xx))
        sizes.append(cnt)
    return lab, sizes


def clean(rgba, min_part=4000):
    """Specks out, the edge colour taken from the opaque inside (no white halo)."""
    a = rgba.astype(np.float32)
    alpha = a[..., 3]
    alpha[alpha < 60] = 0
    # Leftovers of the white background: pale, grey-white and not quite opaque.
    # Enamel is cream and gum pink, so neither is this pale AND this colourless.
    rgbf = a[..., :3]
    pale = (rgbf.min(-1) > 205) & ((rgbf.max(-1) - rgbf.min(-1)) < 28) & (alpha < 235)
    alpha[pale] = 0
    keep = alpha > 0
    lab, sizes = label(keep)
    big = np.zeros(len(sizes) + 1, bool)
    big[1:] = np.array(sizes) >= min_part
    alpha[~big[lab]] = 0
    # Soften the cut a little: alpha ramps over the outermost 1.5 px.
    solid = alpha >= 250
    rgb = a[..., :3].copy()
    known = solid.copy()
    for _ in range(8):  # carry the inside colour outwards, a ring at a time
        acc = np.zeros_like(rgb)
        cnt = np.zeros(alpha.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == 0 and dx == 0:
                    continue
                k = np.roll(np.roll(known, dy, 0), dx, 1)
                acc += np.roll(np.roll(rgb, dy, 0), dx, 1) * k[..., None]
                cnt += k
        grow = (~known) & (cnt > 0)
        rgb[grow] = acc[grow] / cnt[grow][:, None]
        known = known | grow
    out = np.dstack([rgb, alpha]).clip(0, 255).astype(np.uint8)
    out[alpha == 0, :3] = 0
    return out


def load(name):
    return np.array(Image.open(os.path.join(SRC, name)).convert('RGBA'))


def place(img, size=CANVAS, offset=(0, 0)):
    """An image on the 1254 canvas at an offset (the 32 gum is a different size)."""
    canvas = np.zeros((size, size, 4), np.uint8)
    h, w = img.shape[:2]
    ox, oy = offset
    sx0, sy0 = max(0, -ox), max(0, -oy)
    dx0, dy0 = max(0, ox), max(0, oy)
    cw, ch = min(w - sx0, size - dx0), min(h - sy0, size - dy0)
    canvas[dy0:dy0 + ch, dx0:dx0 + cw] = img[sy0:sy0 + ch, sx0:sx0 + cw]
    return canvas


# ── The lower 32, built from single teeth ──────────────────────────────────

def single_teeth():
    """The 32 single teeth of the separate sheet, by FDI: (rgba crop, mask)."""
    sheet = clean(load('Mouthmap_teeth_separate1416.png'), 3000)
    mask = sheet[..., 3] >= 128
    lab, sizes = label(mask)
    parts = []
    for i, s in enumerate(sizes):
        if s < 3000:
            continue
        ys, xs = np.nonzero(lab == i + 1)
        parts.append((ys.mean(), xs.mean(), i + 1, xs.min(), xs.max() + 1, ys.min(), ys.max() + 1))
    assert len(parts) == 32, f'expected 32 single teeth, found {len(parts)}'
    parts.sort(key=lambda p: p[0])
    rows = [sorted(parts[r * 8:(r + 1) * 8], key=lambda p: p[1]) for r in range(4)]
    order = [UPPER[:8], UPPER[8:], LOWER[:8], LOWER[8:]]
    out = {}
    for row, fdis in zip(rows, order):
        for p, fdi in zip(row, fdis):
            _, _, n, x0, x1, y0, y1 = p
            crop = sheet[y0:y1, x0:x1].copy()
            crop[lab[y0:y1, x0:x1] != n] = 0
            # One pixel off the edge: the sheet's outermost ring is lighter than the enamel.
            a = Image.fromarray(crop[..., 3]).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
            crop[..., 3] = np.minimum(crop[..., 3], np.array(a))
            out[fdi] = crop
    return out


def lower_32(singles):
    """The lower arch on the 32 gum: each single tooth turned along the arch and scaled to its socket."""
    canvas = Image.new('RGBA', (CANVAS, CANVAS), (0, 0, 0, 0))
    pts = SOCKETS_32_LOWER
    centres = {}
    for i, fdi in enumerate(LOWER):
        prev_p = pts[max(0, i - 1)]
        next_p = pts[min(len(pts) - 1, i + 1)]
        tx, ty = next_p[0] - prev_p[0], next_p[1] - prev_p[1]
        phi = math.degrees(math.atan2(ty, tx))  # along the arch, 48 -> 38
        spacing = (math.dist(pts[i], prev_p) + math.dist(pts[i], next_p)) / (2 if 0 < i < len(pts) - 1 else 1)
        tooth = Image.fromarray(singles[fdi])
        scale = spacing * 1.04 / tooth.width
        tooth = tooth.resize((max(1, round(tooth.width * scale)), max(1, round(tooth.height * scale))), Image.LANCZOS)
        # PIL turns counter-clockwise for a positive angle: the image's y points down.
        tooth = tooth.rotate(-phi, resample=Image.BICUBIC, expand=True)
        cx, cy = pts[i]
        canvas.alpha_composite(tooth, (round(cx - tooth.width / 2), round(cy - tooth.height / 2)))
        centres[fdi] = pts[i]
    return np.array(canvas), centres


# ── Cutting the arch into teeth ─────────────────────────────────────────────

def contact(arr_lum, alpha, p, q):
    """Where two neighbouring teeth meet: the darkest (or emptiest) point between their centres."""
    n = max(2, int(math.dist(p, q)))
    best, best_t = None, 0.5
    for k in range(n):
        t = 0.3 + 0.4 * k / (n - 1)
        x = p[0] + (q[0] - p[0]) * t
        y = p[1] + (q[1] - p[1]) * t
        xi, yi = int(round(x)), int(round(y))
        if not (0 <= xi < CANVAS and 0 <= yi < CANVAS):
            continue
        # A band across the line: a contact's shadow crosses all of it, a fissure only part.
        ux, uy = -(q[1] - p[1]), q[0] - p[0]
        norm = math.hypot(ux, uy) or 1
        vals = []
        for s in range(-20, 21, 2):
            xs, ys = int(round(x + ux / norm * s)), int(round(y + uy / norm * s))
            if 0 <= xs < CANVAS and 0 <= ys < CANVAS:
                vals.append(arr_lum[ys, xs] * (alpha[ys, xs] / 255))
        v = float(np.mean(vals))
        if best is None or v < best:
            best, best_t = v, t
    return (p[0] + (q[0] - p[0]) * best_t, p[1] + (q[1] - p[1]) * best_t)


def cut(arch, centres, chain):
    """Each tooth's pixels: between its contacts with the teeth before and after it in the arch."""
    alpha = arch[..., 3].astype(np.float32)
    lum = arch[..., :3].astype(np.float32).mean(-1)
    yy, xx = np.mgrid[0:CANVAS, 0:CANVAS]
    opaque = alpha > 0
    teeth = {}
    contacts = {}
    for i, fdi in enumerate(chain):
        if fdi not in centres:
            continue
        c = centres[fdi]
        region = opaque.copy()
        reach = 0.0
        for j in (i - 1, i + 1):
            if 0 <= j < len(chain) and chain[j] in centres:
                o = centres[chain[j]]
                k = contact(lum, alpha, c, o)
                contacts[tuple(sorted((fdi, chain[j])))] = k
                d = (o[0] - c[0], o[1] - c[1])
                region &= ((xx - k[0]) * d[0] + (yy - k[1]) * d[1]) <= 0
                reach = max(reach, math.dist(c, k))
        # Never further than the tooth reaches towards its neighbours (a curved arch's far teeth).
        # The last tooth of an arch has one contact: it reaches further on its free side.
        ends = i == 0 or i == len(chain) - 1 or chain[i - 1] not in centres or chain[i + 1] not in centres
        region &= ((xx - c[0]) ** 2 + (yy - c[1]) ** 2) <= (reach * (3.0 if ends else 1.55)) ** 2
        teeth[fdi] = region
    # A pixel claimed twice goes to the nearer centre.
    owner = np.zeros((CANVAS, CANVAS), np.int32)
    dist = np.full((CANVAS, CANVAS), np.inf)
    for fdi, region in teeth.items():
        c = centres[fdi]
        d = (xx - c[0]) ** 2 + (yy - c[1]) ** 2
        take = region & (d < dist)
        owner[take] = fdi
        dist[take] = d[take]
    return {fdi: owner == fdi for fdi in teeth}, contacts


def tooth_shape(m):
    """The tooth's own shape: specks off, the largest part, holes filled, the edge smoothed."""
    im = Image.fromarray((m * 255).astype(np.uint8))
    im = im.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))   # open: specks and hairs off
    im = im.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))   # close: small dents in
    sm = np.array(im) > 127
    lab, sizes = label(sm)
    if not sizes:
        return m
    biggest = lab == (int(np.argmax(sizes)) + 1)
    # Holes: what the outside cannot reach.
    outside, _ = label(~biggest)
    edge_labels = set(np.unique(np.concatenate([outside[0], outside[-1], outside[:, 0], outside[:, -1]]))) - {0}
    filled = biggest | ~np.isin(outside, list(edge_labels))
    soft = np.array(Image.fromarray((filled * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))) > 127
    return soft


def outline(mask, c, n=72):
    """The outline of a clean shape, smoothed: rays from the centre to where the tooth ends."""
    h, w = mask.shape
    radii = []
    for k in range(n):
        ang = 2 * math.pi * k / n
        dx, dy = math.cos(ang), math.sin(ang)
        r = 0.0
        while True:
            x, y = int(round(c[0] + dx * (r + 1))), int(round(c[1] + dy * (r + 1)))
            if not (0 <= x < w and 0 <= y < h) or not mask[y, x]:
                break
            r += 1
        radii.append(r)
    # A circular moving average: no corner or spike survives.
    rr = np.array(radii, dtype=float)
    k = np.array([1, 2, 3, 2, 1], dtype=float)
    k /= k.sum()
    pad = np.concatenate([rr[-2:], rr, rr[:2]])
    sm = np.convolve(pad, k, mode='valid')
    return [(c[0] + math.cos(2 * math.pi * i / n) * r, c[1] + math.sin(2 * math.pi * i / n) * r) for i, r in enumerate(sm)]


def outline_old(mask, c, n=48):
    """The tooth's outline as a polygon (rays from its centre): for hit areas and drawn outlines."""
    pts = []
    h, w = mask.shape
    for k in range(n):
        ang = 2 * math.pi * k / n
        dx, dy = math.cos(ang), math.sin(ang)
        r, last = 0.0, 0.0
        while True:
            r += 1
            x, y = int(round(c[0] + dx * r)), int(round(c[1] + dy * r))
            if not (0 <= x < w and 0 <= y < h):
                break
            if mask[y, x]:
                last = r
            elif r - last > 6:
                break
        pts.append((c[0] + dx * last, c[1] + dy * last))
    return pts


def save_png(img, path, scale):
    im = Image.fromarray(img)
    if scale != 1:
        im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, optimize=True)


def build(name, gum, arch, centres, chains, out):
    """One layout: the gum, each tooth's image, and where it all goes."""
    save_png(gum, os.path.join(OUT, name, 'gum@2x.png'), 0.8)
    save_png(gum, os.path.join(OUT, name, 'gum@1x.png'), 0.4)
    teeth = {}
    all_contacts = {}
    for chain in chains:
        # Each arch on its own: the gap between them is around y 620-650 in both layouts.
        half = arch.copy()
        if chain is UPPER:
            half[ARCH_SPLIT:] = 0
        else:
            half[:ARCH_SPLIT] = 0
        masks, contacts = cut(half, centres, chain)
        all_contacts.update(contacts)
        for fdi, m in masks.items():
            m = m & (half[..., 3] >= 128)
            ys, xs = np.nonzero(m)
            pad = 4
            x0, x1 = max(0, xs.min() - pad), min(CANVAS, xs.max() + 1 + pad)
            y0, y1 = max(0, ys.min() - pad), min(CANVAS, ys.max() + 1 + pad)
            shape = tooth_shape(m[y0:y1, x0:x1])
            # The picture: the tooth's own pixels, with a 1 px soft edge from its clean shape.
            keep = np.array(Image.fromarray((shape * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.7)))
            img = half[y0:y1, x0:x1].copy()
            img[..., 3] = np.minimum(img[..., 3], keep).astype(np.uint8)
            img[~m[y0:y1, x0:x1] & (keep < 255)] = img[~m[y0:y1, x0:x1] & (keep < 255)] * 0
            ys2, xs2 = np.nonzero(shape)
            xs, ys = xs2 + x0, ys2 + y0
            full = np.zeros_like(m)
            full[y0:y1, x0:x1] = shape
            save_png(img, os.path.join(OUT, name, f'{fdi}@2x.png'), 0.8)
            save_png(img, os.path.join(OUT, name, f'{fdi}@1x.png'), 0.4)
            cx, cy = float(xs.mean()), float(ys.mean())
            poly = outline(full, (cx, cy))
            teeth[str(fdi)] = {
                'x': int(x0), 'y': int(y0), 'w': int(x1 - x0), 'h': int(y1 - y0),
                'cx': round(cx, 1), 'cy': round(cy, 1),
                # Outline in the tooth's own box, 0-1.
                'poly': [[round(min(1, max(0, (px - x0) / (x1 - x0))), 3), round(min(1, max(0, (py - y0) / (y1 - y0))), 3)] for px, py in poly],
            }
    # FDI numbers: just outside the tooth's own outline, along the line from the
    # arch's middle through the tooth; the back teeth's to the side, so the last
    # molars of the two arches (18 / 48, 28 / 38) do not meet where the arches do.
    for chain in chains:
        here = [teeth[str(f)] for f in chain if str(f) in teeth]
        mx = sum(t['cx'] for t in here) / len(here)
        my = sum(t['cy'] for t in here) / len(here)
        for f in chain:
            t = teeth.get(str(f))
            if not t:
                continue
            vx, vy = t['cx'] - mx, t['cy'] - my
            if f % 10 >= 4:
                vy *= 0.25
            norm = math.hypot(vx, vy) or 1
            ux, uy = vx / norm, vy / norm
            # How far the tooth reaches that way: its outline's farthest point.
            far = max(((t['x'] + px * t['w']) - t['cx']) * ux + ((t['y'] + py * t['h']) - t['cy']) * uy for px, py in t['poly'])
            reach = far + 28
            t['lx'] = round(t['cx'] + ux * reach, 1)
            t['ly'] = round(t['cy'] + uy * reach, 1)
    # A margin all round, so no number is cut at the edge: everything moves in by PAD.
    for t in teeth.values():
        for k in ('x', 'y'):
            t[k] += PAD
        for k in ('cx', 'cy', 'lx', 'ly'):
            t[k] = round(t[k] + PAD, 1)
    out[name] = {
        'size': CANVAS + 2 * PAD,
        'gum': [PAD, PAD, CANVAS, CANVAS],
        'teeth': teeth,
        'contacts': {f'{a}-{b}': [round(p[0] + PAD, 1), round(p[1] + PAD, 1)] for (a, b), p in all_contacts.items()},
    }


def main():
    layouts = {}
    # 28: the artwork as it is.
    gum28 = clean(load('Mouthmap_gum1416.png'))
    teeth28 = clean(load('Mouthmap_teeth1416.png'), 20000)
    build('28', gum28, teeth28, CENTRES_28, [UPPER, LOWER], layouts)
    # 32: the 16-socket gum, its upper teeth, a lower arch built from single teeth.
    gum32 = place(clean(load('Mouthmap_gum1616.png')), offset=GUM_32_OFFSET)
    teeth32 = clean(load('Mouthmap_teeth1616.png'), 20000)
    teeth32[640:] = 0  # its lower arch is not used (see the header)
    lower, lower_centres = lower_32(single_teeth())
    arch32 = Image.fromarray(teeth32)
    arch32.alpha_composite(Image.fromarray(lower))
    build('32', gum32, np.array(arch32), {**CENTRES_32_UPPER, **lower_centres}, [UPPER, LOWER], layouts)
    with open(os.path.join(OUT, 'layout.json'), 'w', encoding='utf-8') as f:
        json.dump(layouts, f, separators=(',', ':'))
    # A preview of each layout, to look at (not used by the app).
    for name in layouts:
        size = layouts[name]['size']
        prev = Image.new('RGBA', (size, size), (255, 255, 255, 255))
        prev.alpha_composite(Image.open(os.path.join(OUT, name, 'gum@2x.png')).resize((CANVAS, CANVAS)), (PAD, PAD))
        for fdi, t in layouts[name]['teeth'].items():
            im = Image.open(os.path.join(OUT, name, f'{fdi}@2x.png')).resize((t['w'], t['h']))
            prev.alpha_composite(im, (t['x'], t['y']))
        prev.convert('RGB').save(os.path.join(ROOT, 'docs', 'design', f'mouthmap-preview-{name}.png'))
    print('ok', {k: len(v['teeth']) for k, v in layouts.items()})


if __name__ == '__main__':
    main()
