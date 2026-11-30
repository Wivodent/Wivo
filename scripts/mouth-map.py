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

Every tooth sits on its socket. The designer's teeth do not quite match their
gum (each tooth 5-35 px outward of its socket, spaced ~10 % wider), so the
sockets are found in the gum picture (detect_sockets: a circle Hough transform
on the socket walls, then a circle fitted to each wall) and every tooth is
moved so its centre is its socket's centre, scaled by how much closer its
sockets are than its teeth were (neighbours still meet as drawn), and turned
by how much the arch of sockets turns there against the arch of teeth.
The 28 gum's LOWER arch has 16 sockets for 14 teeth (the designer drew it like
the 32's): the teeth take the front 14, and the two back ones, where the wisdom
teeth would be, are filled with smooth gum (heal), as an empty socket on a
tooth chart reads as a missing tooth.

Each tooth's FDI number sits on the arch's outward normal at the tooth's own
centre (the normal of the line of sockets there), a fixed gap outside the
tooth; two numbers that would touch move further out along their own normals.

The artwork came with a white background taken out roughly: many pixels with
alpha 1-60 (specks around everything) and edge pixels still mixed with white.
Cleaning: alpha below 60 is 0, only the large shapes are kept, and the colour
of every edge pixel is taken from the opaque enamel / gum next to it, so no
light halo shows on a dark page.

Each tooth is cut from its arch image where it meets its neighbours: the
darkest point (the contact) on the line between the two teeth's centres, cut
square to that line. Tooth centres in the arch images are given below by hand
(read off the artwork once; the image's teeth touch, so they cannot be told
apart by shape); only the cutting uses them.

    python scripts/mouth-map.py --sockets   draws the found sockets on each gum
                                            (docs/design/mouthmap-sockets-*.png)
"""
import json
import math
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs', 'design')
OUT = os.path.join(ROOT, 'src', 'renderer', 'src', 'assets', 'mouthmap')
CANVAS = 1254

UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]
WISDOM = {18, 28, 38, 48}

# Tooth centres in the arch images on the 1254 canvas, read off the artwork, for cutting (see the header).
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
GUM_32_OFFSET = (4, -4)
ARCH_SPLIT = 635
# The map's margin round the artwork (for the numbers).
PAD = 48
# An FDI number's box on the map (font 30, bold, two digits, the 6 px white edge), and its gap from the tooth.
LABEL_W, LABEL_H, LABEL_GAP = 44, 32, 10
# Two numbers keep at least this far apart.
LABEL_MARGIN = 4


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


# ── The sockets in the gum ──────────────────────────────────────────────────

def blur(img, s):
    """A Gaussian blur of a float array (separable)."""
    k = np.exp(-np.arange(-3 * s, 3 * s + 1) ** 2 / (2 * s * s))
    k /= k.sum()
    out = np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 0, img)
    return np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 1, out)


def fit_circle(px, py):
    """Least-squares circle through points: (cx, cy, r)."""
    A = np.column_stack([px, py, np.ones_like(px)])
    (D, E, F), *_ = np.linalg.lstsq(A, px ** 2 + py ** 2, rcond=None)
    cx, cy = D / 2, E / 2
    return float(cx), float(cy), float(math.sqrt(F + cx * cx + cy * cy))


def detect_sockets(gum, rmin=14, rmax=60):
    """
    Every socket in a gum picture on the 1254 canvas, by arch, in chart order
    (image left to right: 18 -> 28 and 48 -> 38): [(x, y, r)], r the wall's radius.

    1. A socket is a round pit: its wall is a ring of strong edges whose
       gradients all point at its centre. Every strong edge pixel votes along
       its gradient (both ways, radii rmin..rmax); the votes pile up at socket
       centres (a circle Hough transform). Peaks, strongest first, at least 40 px
       apart (the smallest socket spacing is 46), down to 45 % of the strongest
       (the weakest socket is ~58 %, anything else under ~40 %).
    2. Each peak is refined: rays from it find the strongest edge across the
       ray within reach (not past half-way to the next socket), and a circle is
       fitted to those points, outliers dropped, three times over.
    """
    a = gum[..., 3].astype(np.float32) / 255
    lum = gum[..., :3].astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)
    L = np.array(Image.fromarray(lum.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))).astype(np.float32)
    # Not the gum's own outer edge: well inside it only.
    inside = np.array(Image.fromarray((a > 0.9).astype(np.uint8) * 255).filter(ImageFilter.MinFilter(15))) > 0
    gy, gx = np.gradient(L)
    mag = np.hypot(gx, gy)
    mag[~inside] = 0
    ys, xs = np.nonzero(mag > np.percentile(mag[inside], 80))
    w = mag[ys, xs]
    ux, uy = gx[ys, xs] / w, gy[ys, xs] / w
    H, W = L.shape
    acc = np.zeros(H * W)
    for r in range(rmin, rmax + 1):
        for sgn in (1, -1):
            cx = np.round(xs + sgn * ux * r).astype(int)
            cy = np.round(ys + sgn * uy * r).astype(int)
            ok = (cx >= 0) & (cx < W) & (cy >= 0) & (cy < H)
            acc += np.bincount(cy[ok] * W + cx[ok], weights=w[ok], minlength=H * W)
    acc = blur(acc.reshape(H, W), 2)
    peaks, top = [], acc.max()
    while True:
        y, x = np.unravel_index(np.argmax(acc), acc.shape)
        if acc[y, x] < 0.45 * top:
            break
        peaks.append((float(x), float(y)))
        acc[max(0, y - 40):y + 41, max(0, x - 40):x + 41] = 0

    def refine(c):
        reach = min(math.dist(c, q) for q in peaks if q != c)
        rlo, rhi = int(0.2 * reach), int(0.56 * reach)
        cx, cy = c
        for _ in range(3):
            px, py = [], []
            for k in range(90):
                ang = 2 * math.pi * k / 90
                dx, dy = math.cos(ang), math.sin(ang)
                best, br = 0.0, None
                for r in range(rlo, rhi):
                    x, y = int(round(cx + dx * r)), int(round(cy + dy * r))
                    if not (0 <= x < W and 0 <= y < H):
                        break
                    v = abs(gx[y, x] * dx + gy[y, x] * dy)
                    if v > best:
                        best, br = v, r
                if br:
                    px.append(cx + dx * br)
                    py.append(cy + dy * br)
            px, py = np.array(px), np.array(py)
            for _ in range(3):
                fx, fy, fr = fit_circle(px, py)
                d = np.abs(np.hypot(px - fx, py - fy) - fr)
                keep = d < max(3, 2.5 * float(np.median(d)))
                px, py = px[keep], py[keep]
            cx, cy = fx, fy
        return (cx, cy, fr)

    sockets = [refine(p) for p in peaks]
    upper = [s for s in sockets if s[1] < ARCH_SPLIT]
    lower = [s for s in sockets if s[1] >= ARCH_SPLIT]
    # Arch order: by the angle round a point between the arches.
    mx = sum(s[0] for s in sockets) / len(sockets)
    upper.sort(key=lambda s: math.atan2(s[1] - ARCH_SPLIT, s[0] - mx))
    lower.sort(key=lambda s: -math.atan2(s[1] - ARCH_SPLIT, s[0] - mx))
    return {'upper': upper, 'lower': lower}


def socket_map(sockets, chains):
    """FDI -> socket, and the sockets no tooth takes. A 16-socket arch under 14 teeth leaves its two back ones free."""
    out, free = {}, []
    for chain, found in zip(chains, (sockets['upper'], sockets['lower'])):
        if len(found) == len(chain) + 2:
            free += [found[0], found[-1]]
            found = found[1:-1]
        assert len(found) == len(chain), f'{len(found)} sockets for {len(chain)} teeth'
        out.update(zip(chain, found))
    return out, free


def draw_sockets(gum, sockets, path):
    """The found sockets over the gum, to check by eye."""
    im = Image.new('RGBA', gum.shape[1::-1], (255, 255, 255, 255))
    im.alpha_composite(Image.fromarray(gum))
    d = ImageDraw.Draw(im)
    for arch in sockets.values():
        for i, (x, y, r) in enumerate(arch):
            d.ellipse((x - r, y - r, x + r, y + r), outline=(37, 99, 235, 255), width=2)
            d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=(37, 99, 235, 255))
            d.text((x + 5, y + 5), str(i), fill=(0, 0, 0, 255))
    im.convert('RGB').save(path)


def heal(gum, free):
    """
    The sockets no tooth takes, filled with smooth gum (a harmonic fill from the
    gum round them, feathered in): the 28 gum's lower arch has two more sockets
    than the 28 chart has teeth, and an empty socket on a tooth chart reads as
    a missing tooth.
    """
    out = gum.astype(np.float32)
    H, W = gum.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W]
    solid = gum[..., 3] >= 250
    for x, y, r in free:
        R = r * 1.3
        d = np.hypot(xx - x, yy - y)
        hole = (d < R) & solid
        rgb = out[..., :3].copy()
        rgb[hole] = rgb[(d >= R) & (d < R + 6) & solid].mean(0)
        for _ in range(1500):
            avg = (np.roll(rgb, 1, 0) + np.roll(rgb, -1, 0) + np.roll(rgb, 1, 1) + np.roll(rgb, -1, 1)) / 4
            rgb[hole] = avg[hole]
        w = (np.clip((R - d) / 6, 0, 1) * hole)[..., None]
        out[..., :3] = out[..., :3] * (1 - w) + rgb * w
    return out.clip(0, 255).astype(np.uint8)


def arch_turn(pts, i):
    """
    The arch's direction at point i of a chain of points, radians: a parabola
    through the five points round it (fewer at the ends), its slope at i. Smooth,
    so one socket found a pixel or two off does not turn its neighbours' teeth.
    """
    lo = max(0, min(i - 2, len(pts) - 5))
    idx = list(range(lo, min(len(pts), lo + 5)))
    t = np.array(idx, float) - i
    deg = min(2, len(idx) - 1)
    dx = np.polyfit(t, [pts[j][0] for j in idx], deg)[-2]
    dy = np.polyfit(t, [pts[j][1] for j in idx], deg)[-2]
    return math.atan2(dy, dx)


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


def lower_32(singles, sockets):
    """The lower arch on the 32 gum: each single tooth turned along the arch and scaled to its socket."""
    canvas = Image.new('RGBA', (CANVAS, CANVAS), (0, 0, 0, 0))
    pts = [(round(x), round(y)) for x, y, _ in sockets]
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


def calibrate(img, shape, x0, y0, c, target, s, theta):
    """
    A tooth's picture and shape (a crop at x0, y0 on the canvas) moved so its
    centre c lands on target, scaled by s and turned by theta (radians) about c.
    Returns (picture, shape, x, y) of the new crop.
    """
    h, w = shape.shape
    co, si = math.cos(theta), math.sin(theta)

    def fwd(px, py):
        dx, dy = px - c[0], py - c[1]
        return target[0] + s * (co * dx - si * dy), target[1] + s * (si * dx + co * dy)

    qs = [fwd(px, py) for px, py in ((x0, y0), (x0 + w, y0), (x0, y0 + h), (x0 + w, y0 + h))]
    X0, Y0 = math.floor(min(q[0] for q in qs)) - 2, math.floor(min(q[1] for q in qs)) - 2
    W, H = math.ceil(max(q[0] for q in qs)) + 2 - X0, math.ceil(max(q[1] for q in qs)) + 2 - Y0
    # PIL asks the other way round: for each new pixel, where it comes from in the crop.
    a, b, d, e = co / s, si / s, -si / s, co / s
    data = (a, b, a * (X0 - target[0]) + b * (Y0 - target[1]) + c[0] - x0,
            d, e, d * (X0 - target[0]) + e * (Y0 - target[1]) + c[1] - y0)
    # Premultiplied while it is resampled: no dark fringe from the transparent pixels.
    pic = Image.fromarray(img, 'RGBA').convert('RGBa').transform((W, H), Image.AFFINE, data, resample=Image.BICUBIC).convert('RGBA')
    m = Image.fromarray((shape * 255).astype(np.uint8)).transform((W, H), Image.AFFINE, data, resample=Image.BILINEAR)
    return np.array(pic), np.array(m) > 127, X0, Y0


def meet(ma, mb, ca, cb):
    """Where two placed teeth meet: half-way between where the one ends and the other begins, on the line between their centres."""
    n = max(2, int(math.dist(ca, cb)))
    pts = [(ca[0] + (cb[0] - ca[0]) * k / n, ca[1] + (cb[1] - ca[1]) * k / n) for k in range(n + 1)]
    ina = [k for k, (x, y) in enumerate(pts) if ma[int(round(y)), int(round(x))]]
    inb = [k for k, (x, y) in enumerate(pts) if mb[int(round(y)), int(round(x))]]
    k = (max(ina) + min(inb)) / 2
    return (ca[0] + (cb[0] - ca[0]) * k / n, ca[1] + (cb[1] - ca[1]) * k / n)


def place_labels(teeth, chains, sock):
    """
    Each FDI number on the arch's outward normal at its tooth's centre: the
    normal of the line of sockets there, pointing away from the arch's middle.
    Its box (LABEL_W x LABEL_H) starts LABEL_GAP past the tooth's farthest
    point that way. Two boxes that would touch both move further out, each
    along its own normal: never sideways, so a number stays in line with its tooth.
    """
    for chain in chains:
        S = [sock[f][:2] for f in chain]
        mx, my = sum(p[0] for p in S) / len(S), sum(p[1] for p in S) / len(S)
        for i, f in enumerate(chain):
            ang = arch_turn(S, i)
            nx, ny = math.sin(ang), -math.cos(ang)
            if nx * (S[i][0] - mx) + ny * (S[i][1] - my) < 0:
                nx, ny = -nx, -ny
            t = teeth[str(f)]
            far = max(((t['x'] + u * t['w']) - t['cx']) * nx + ((t['y'] + v * t['h']) - t['cy']) * ny for u, v in t['poly'])
            t['nx'], t['ny'] = nx, ny
            t['_reach'] = far + LABEL_GAP + abs(nx) * LABEL_W / 2 + abs(ny) * LABEL_H / 2

    def centre(t):
        return t['cx'] + t['nx'] * t['_reach'], t['cy'] + t['ny'] * t['_reach']

    def touch(a, b):
        (ax, ay), (bx, by) = centre(a), centre(b)
        return abs(ax - bx) < LABEL_W + LABEL_MARGIN and abs(ay - by) < LABEL_H + LABEL_MARGIN

    every = list(teeth.values())
    for _ in range(400):
        moved = False
        for i, a in enumerate(every):
            for b in every[i + 1:]:
                if touch(a, b):
                    a['_reach'] += 1
                    b['_reach'] += 1
                    moved = True
        if not moved:
            break
    assert not moved, 'the numbers could not be pulled apart'
    for t in every:
        t['lx'], t['ly'] = (round(v, 1) for v in centre(t))
        t['nx'], t['ny'] = round(t['nx'], 4), round(t['ny'], 4)
        del t['_reach']


def build(name, gum, arch, centres, sockets, out):
    """One layout: the gum, each tooth's image on its socket, and where it all goes."""
    chains = [[f for f in UPPER if f in centres], [f for f in LOWER if f in centres]]
    sock, free = socket_map(sockets, chains)
    if free:
        print(name, 'free sockets filled:', [(round(x), round(y)) for x, y, _ in free])
        gum = heal(gum, free)
    save_png(gum, os.path.join(OUT, name, 'gum@2x.png'), 0.8)
    save_png(gum, os.path.join(OUT, name, 'gum@1x.png'), 0.4)
    # 1. Each tooth cut from the arch image, where the designer drew it.
    cuts = {}
    for chain in chains:
        # Each arch on its own: the gap between them is around y 620-650 in both layouts.
        half = arch.copy()
        if chain[0] in UPPER:
            half[ARCH_SPLIT:] = 0
        else:
            half[:ARCH_SPLIT] = 0
        masks, _ = cut(half, centres, chain)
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
            cuts[fdi] = (img, shape, int(x0), int(y0), (float(xs2.mean() + x0), float(ys2.mean() + y0)))
    # 2. Each tooth onto its socket (see the header).
    teeth, placed = {}, {}
    for chain in chains:
        C = [cuts[f][4] for f in chain]
        S = [sock[f][:2] for f in chain]
        # Scale: how much closer the sockets are than the teeth were, on either side, then 1-2-1 smoothed.
        raw = []
        for i in range(len(chain)):
            near = [j for j in (i - 1, i + 1) if 0 <= j < len(chain)]
            raw.append(sum(math.dist(S[i], S[j]) / math.dist(C[i], C[j]) for j in near) / len(near))
        scales = [(raw[max(0, i - 1)] + 2 * raw[i] + raw[min(len(raw) - 1, i + 1)]) / 4 for i in range(len(raw))]
        for i, fdi in enumerate(chain):
            s = scales[i]
            turn = (arch_turn(S, i) - arch_turn(C, i) + math.pi) % (2 * math.pi) - math.pi
            assert 0.6 < s < 1.3 and abs(turn) < 0.5, f'{name}/{fdi}: scale {s:.2f}, turn {math.degrees(turn):.0f} deg'
            img, shape, x0, y0, c = cuts[fdi]
            pic, m, X0, Y0 = calibrate(img, shape, x0, y0, c, S[i], s, turn)
            H, W = m.shape
            assert X0 >= 0 and Y0 >= 0 and X0 + W <= CANVAS and Y0 + H <= CANVAS, f'{name}/{fdi} off the canvas'
            save_png(pic, os.path.join(OUT, name, f'{fdi}@2x.png'), 0.8)
            save_png(pic, os.path.join(OUT, name, f'{fdi}@1x.png'), 0.4)
            full = np.zeros((CANVAS, CANVAS), bool)
            full[Y0:Y0 + H, X0:X0 + W] = m
            placed[fdi] = full
            ys, xs = np.nonzero(m)
            cx, cy = float(xs.mean() + X0), float(ys.mean() + Y0)
            assert math.dist((cx, cy), S[i]) < 1.5, f'{name}/{fdi}: centre {cx:.1f},{cy:.1f} is not on its socket {S[i]}'
            print(f'{name}/{fdi}: moved {math.dist(c, S[i]):5.1f} px, scale {s:.3f}, turn {math.degrees(turn):+5.1f} deg')
            poly = outline(full, (cx, cy))
            sx, sy, sr = sock[fdi]
            teeth[str(fdi)] = {
                'x': X0, 'y': Y0, 'w': W, 'h': H,
                'cx': round(cx, 1), 'cy': round(cy, 1),
                # Outline in the tooth's own box, 0-1.
                'poly': [[round(min(1, max(0, (px - X0) / W)), 3), round(min(1, max(0, (py - Y0) / H)), 3)] for px, py in poly],
                # Its socket in the gum: centre and radius.
                'sx': round(sx, 1), 'sy': round(sy, 1), 'sr': round(sr, 1),
            }
    # 3. Where neighbours meet (bridge connectors), as they now stand.
    contacts = {}
    for chain in chains:
        for a, b in zip(chain, chain[1:]):
            ta, tb = teeth[str(a)], teeth[str(b)]
            contacts[tuple(sorted((a, b)))] = meet(placed[a], placed[b], (ta['cx'], ta['cy']), (tb['cx'], tb['cy']))
    # 4. The numbers.
    place_labels(teeth, chains, sock)
    # A margin all round, so no number is cut at the edge: everything moves in by PAD.
    size = CANVAS + 2 * PAD
    for fdi, t in teeth.items():
        for k in ('x', 'y'):
            t[k] += PAD
        for k in ('cx', 'cy', 'lx', 'ly', 'sx', 'sy'):
            t[k] = round(t[k] + PAD, 1)
        assert LABEL_W / 2 <= t['lx'] <= size - LABEL_W / 2 and LABEL_H / 2 <= t['ly'] <= size - LABEL_H / 2, f'{name}/{fdi}: its number is off the map'
    out[name] = {
        'size': size,
        'gum': [PAD, PAD, CANVAS, CANVAS],
        'teeth': teeth,
        'contacts': {f'{a}-{b}': [round(p[0] + PAD, 1), round(p[1] + PAD, 1)] for (a, b), p in contacts.items()},
    }


def main():
    gum28 = clean(load('Mouthmap_gum1416.png'))
    gum32 = place(clean(load('Mouthmap_gum1616.png')), offset=GUM_32_OFFSET)
    sockets28, sockets32 = detect_sockets(gum28), detect_sockets(gum32)
    for name, gum, sockets in (('28', gum28, sockets28), ('32', gum32, sockets32)):
        print(name, 'sockets', {k: len(v) for k, v in sockets.items()})
        if '--sockets' in sys.argv:
            draw_sockets(gum, sockets, os.path.join(SRC, f'mouthmap-sockets-{name}.png'))
    if '--sockets' in sys.argv:
        return
    layouts = {}
    # 28: the artwork's teeth, each on its socket.
    teeth28 = clean(load('Mouthmap_teeth1416.png'), 20000)
    build('28', gum28, teeth28, CENTRES_28, sockets28, layouts)
    # 32: the 16-socket gum, its upper teeth, a lower arch built from single teeth.
    teeth32 = clean(load('Mouthmap_teeth1616.png'), 20000)
    teeth32[640:] = 0  # its lower arch is not used (see the header)
    lower, lower_centres = lower_32(single_teeth(), sockets32['lower'])
    arch32 = Image.fromarray(teeth32)
    arch32.alpha_composite(Image.fromarray(lower))
    build('32', gum32, np.array(arch32), {**CENTRES_32_UPPER, **lower_centres}, sockets32, layouts)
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
