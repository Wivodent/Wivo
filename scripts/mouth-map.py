"""
The mouth map's artwork (Add Job's tooth chart, docs/ADD-JOB-PLAN.md): cuts the
designer's PNGs in docs/design/ into the app's assets.

    python scripts/mouth-map.py            (Pillow + numpy; docs/design/ is not in git)

Out, in src/renderer/src/assets/mouthmap/:
  teeth/<fdi>@1x.png, @2x.png      every tooth
  gum/upper@1x.png, @2x.png        each arch's gum, already fitted to its teeth
  gum/lower@1x.png, @2x.png
  layout.json                      where everything goes: "32", and "28" (the
                                   same places, without 18, 28, 38, 48)

The teeth: Mouthmap_teeth1416.png, the full arches as the designer drew them
(14 per arch), each tooth at its own size and place. They are cut apart where
they meet: the darkest point (the contact) on the line between two teeth's
centres, cut square to that line. The tooth centres for that are given below by
hand (read off the artwork once; the teeth touch, so they cannot be told apart
by shape). The wisdom teeth come from the single teeth of
Mouthmap_teeth_separate1416.png (rows 18->11, 21->28, 48->41, 31->38, checked
against the shapes), at the arch's own scale (its molars against the sheet's),
turned along the arch and put just behind the 7, touching it. The two arches'
back teeth would then meet, so the lower arch (its teeth and its gum) moves
down as a whole.

The gum: Mouthmap_gum_smooth.png, both arches with a smooth ridge, no sockets,
on a white background (keyed out here). The gum is fitted to the teeth, not the
teeth to the gum: each arch on its own is scaled (across and down separately)
and moved so that the ridge's crest, its centre line (traced along rays from
the arch's opening: the brightest line between the outer edge and the palate),
runs under the teeth's centres, while every tooth stays at least GUM_MARGIN
inside the gum's outer edge. A missing tooth shows the smooth ridge.

28 teeth (Settings -> Case setup -> Tooth chart): the 32 layout without the
wisdom teeth. Every other tooth is in the same place, so "Show wisdom teeth"
and a job with a wisdom tooth move nothing else.

Each tooth's FDI number sits on the arch's outward normal at the tooth's own
centre (the normal of the line of tooth centres there), a fixed gap outside the
tooth; two numbers that would touch move further out along their own normals.

The artwork came with a background taken out roughly: many pixels with alpha
1-60 (specks around everything) and edge pixels still mixed with white.
Cleaning: alpha below 60 is 0, only the large shapes are kept, and the colour
of every edge pixel is taken from the opaque enamel / gum next to it, so no
light halo shows on a dark page.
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

# Tooth centres in Mouthmap_teeth1416.png, read off the artwork, for cutting (see the header).
CENTRES = {
    17: (300, 533), 16: (330, 419), 15: (355, 318), 14: (386, 243), 13: (433, 172), 12: (499, 129), 11: (580, 110),
    21: (675, 110), 22: (755, 132), 23: (820, 173), 24: (867, 243), 25: (897, 318), 26: (923, 418), 27: (952, 533),
    47: (311, 718), 46: (336, 834), 45: (375, 932), 44: (410, 1011), 43: (459, 1082), 42: (521, 1117), 41: (590, 1129),
    31: (660, 1129), 32: (730, 1118), 33: (793, 1083), 34: (842, 1012), 35: (877, 933), 36: (915, 835), 37: (940, 718),
}
ARCH_SPLIT = 635
# The map's margin round everything (gum, teeth, numbers).
PAD = 12
# An FDI number's box on the map (font 30, bold, two digits, the 6 px white edge), and its gap from the tooth.
LABEL_W, LABEL_H, LABEL_GAP = 44, 32, 10
# Two numbers keep at least this far apart.
LABEL_MARGIN = 4
# Gum showing beyond every tooth's outline, at least (map px).
GUM_MARGIN = 10
# Between the two arches' gums, at least (map px), once the wisdom teeth are in.
ARCH_GAP = 28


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


# ── Cutting the arch into teeth ─────────────────────────────────────────────

def single_teeth():
    """The 32 single teeth of the separate sheet, by FDI: rgba crop."""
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


def place_labels(teeth, chains):
    """
    Each FDI number on the arch's outward normal at its tooth's centre: the
    normal of the line of tooth centres there, pointing away from the arch's middle.
    Its box (LABEL_W x LABEL_H) starts LABEL_GAP past the tooth's farthest
    point that way. Two boxes that would touch both move further out, each
    along its own normal: never sideways, so a number stays in line with its tooth.
    """
    for chain in chains:
        S = [(teeth[str(f)]['cx'], teeth[str(f)]['cy']) for f in chain]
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


# ── The wisdom teeth ────────────────────────────────────────────────────────

def area(mask):
    return float(np.count_nonzero(mask))


def add_wisdom(cuts, singles):
    """
    18, 28, 38, 48 from the single-teeth sheet into `cuts` (fdi -> (img, shape, x0, y0, centre)):
    at the arch's own scale (the arch's molars against the sheet's), turned along
    the arch, its centre on the line the arch's last teeth run along, as close
    behind the 7 as it goes without overlapping it.
    """
    molars = [16, 17, 26, 27, 36, 37, 46, 47]
    k = float(np.median([math.sqrt(area(cuts[f][1]) / area(singles[f][..., 3] >= 128)) for f in molars]))
    for w, chain in ((18, [14, 15, 16, 17]), (28, [24, 25, 26, 27]), (48, [44, 45, 46, 47]), (38, [34, 35, 36, 37])):
        pts = [cuts[f][4] for f in chain]
        ang = arch_turn(pts, len(pts) - 1)  # along the arch, toward the wisdom tooth
        ux, uy = math.cos(ang), math.sin(ang)
        # The sheet's rows run along the arch in chart order (18 -> 28, 48 -> 38).
        turn = ang + math.pi if w in (18, 48) else ang
        crop = singles[w]
        shape = crop[..., 3] >= 128
        ys, xs = np.nonzero(shape)
        c = (float(xs.mean()), float(ys.mean()))
        img7, shape7, x7, y7, c7 = cuts[chain[-1]]
        full7 = np.zeros((CANVAS, CANVAS), bool)
        full7[y7:y7 + shape7.shape[0], x7:x7 + shape7.shape[1]] = shape7
        d = 20
        while True:
            pic, m, X0, Y0 = calibrate(crop, shape, 0, 0, c, (c7[0] + ux * d, c7[1] + uy * d), k, turn)
            H, W = m.shape
            if not (full7[Y0:Y0 + H, X0:X0 + W] & m).any():
                break
            d += 1
        m = tooth_shape(m)
        ys, xs = np.nonzero(m)
        cuts[w] = (pic, m, X0, Y0, (float(xs.mean() + X0), float(ys.mean() + Y0)))
    print(f'wisdom teeth at scale {k:.3f} of the sheet')


# ── The gum ─────────────────────────────────────────────────────────────────

def depth(mask, reach=80):
    """Signed distance to the mask's edge, in px (chessboard): inside > 0, outside < 0, capped at +-reach."""
    out = np.zeros(mask.shape, np.int16)
    m = Image.fromarray(mask.astype(np.uint8) * 255)
    inner = m
    for i in range(reach):
        inner = inner.filter(ImageFilter.MinFilter(3))
        a = np.array(inner) > 0
        if not a.any():
            break
        out[a] += 1
    outer = m
    for i in range(reach):
        outer = outer.filter(ImageFilter.MaxFilter(3))
        out[~(np.array(outer) > 0)] -= 1
    return out


def gum_arches():
    """
    Mouthmap_gum_smooth.png, background keyed out: (rgba, [upper mask, lower mask], luminance).
    The background is the near-white that reaches the picture's edge (the gum's own
    highlights are inside it and stay); the gum's edge pixels get their alpha from
    how far they are from that white, and their colour from the gum beside them.
    """
    rgb = np.array(Image.open(os.path.join(SRC, 'mouthmap_gum_smooth.png')).convert('RGB')).astype(np.float32)
    chroma = rgb.max(-1) - rgb.min(-1)
    lum = rgb.mean(-1)
    whitish = (lum > 225) & (chroma < 24)
    lab, sizes = label(whitish)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    background = np.isin(lab, list(edge))
    alpha = np.where(background, 0, 255).astype(np.float32)
    # Soft edge: the last ring of gum fades by its whiteness.
    ring = ~background & (np.array(Image.fromarray(background.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5))) > 0)
    alpha[ring] = np.clip(chroma[ring] / 90, 0, 1) * 255
    rgba = clean(np.dstack([rgb, alpha]).clip(0, 255).astype(np.uint8), 20000)
    gum = rgba[..., 3] > 0
    lab, sizes = label(gum)
    parts = sorted((i + 1 for i, s in enumerate(sizes) if s > 20000), key=lambda n: np.nonzero(lab == n)[0].mean())
    assert len(parts) == 2, f'expected two arches, found {len(parts)}'
    return rgba, [lab == n for n in parts], lum


def crest(mask, lum, upper):
    """
    The ridge's centre line, in arch order (left to right in the picture): along
    rays from the middle of the arch's opening, the brightest point (lit crest)
    between 15 and 110 px in from the outer edge.
    """
    L = np.array(Image.fromarray(lum.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))).astype(np.float32)
    ys, xs = np.nonzero(mask)
    px = float(xs.mean())
    py = float(ys.max() if upper else ys.min())
    H, W = mask.shape
    pts = []
    for k in range(181):
        t = math.radians(180 + k) if upper else math.radians(180 - k)
        dx, dy = math.cos(t), math.sin(t)
        run = []
        for r in range(1, 900):
            x, y = int(round(px + dx * r)), int(round(py + dy * r))
            if not (0 <= x < W and 0 <= y < H):
                break
            run.append((r, mask[y, x], L[y, x]))
        inside = [r for r, m, _ in run if m]
        if not inside:
            continue
        ro = max(inside)
        span = [(v, r) for r, m, v in run if m and ro - 110 <= r <= ro - 15]
        if len(span) < 60:  # the ray only grazes the ridge's end
            continue
        rc = max(span)[1]
        pts.append((k, rc))
    # Smooth the crest's distance along the arch: a moving average over 9 rays.
    ks = [k for k, _ in pts]
    rs = np.array([r for _, r in pts], float)
    sm = np.convolve(np.pad(rs, 4, mode='edge'), np.ones(9) / 9, mode='valid')
    out = []
    for k, r in zip(ks, sm):
        t = math.radians(180 + k) if upper else math.radians(180 - k)
        out.append((px + math.cos(t) * r, py + math.sin(t) * r))
    return out


def seg_dist(p, line):
    """Distance from a point to a polyline."""
    best = 1e9
    for a, b in zip(line, line[1:]):
        vx, vy = b[0] - a[0], b[1] - a[1]
        t = max(0.0, min(1.0, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / ((vx * vx + vy * vy) or 1)))
        best = min(best, math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy))
    return best


def nelder_mead(f, x0, steps, iters=400):
    """Minimise f from x0 (a small, dependency-free Nelder-Mead)."""
    pts = [list(x0)] + [[v + (steps[i] if j == i else 0) for j, v in enumerate(x0)] for i in range(len(x0))]
    vals = [f(p) for p in pts]
    for _ in range(iters):
        order = sorted(range(len(pts)), key=lambda i: vals[i])
        pts, vals = [pts[i] for i in order], [vals[i] for i in order]
        cen = [sum(p[j] for p in pts[:-1]) / (len(pts) - 1) for j in range(len(x0))]
        refl = [c + (c - w) for c, w in zip(cen, pts[-1])]
        fr = f(refl)
        if fr < vals[0]:
            exp = [c + 2 * (c - w) for c, w in zip(cen, pts[-1])]
            fe = f(exp)
            pts[-1], vals[-1] = (exp, fe) if fe < fr else (refl, fr)
        elif fr < vals[-2]:
            pts[-1], vals[-1] = refl, fr
        else:
            con = [c + 0.5 * (w - c) for c, w in zip(cen, pts[-1])]
            fc = f(con)
            if fc < vals[-1]:
                pts[-1], vals[-1] = con, fc
            else:
                pts = [pts[0]] + [[a + 0.5 * (b - a) for a, b in zip(pts[0], p)] for p in pts[1:]]
                vals = [vals[0]] + [f(p) for p in pts[1:]]
    i = min(range(len(pts)), key=lambda i: vals[i])
    return pts[i], vals[i]


def fit_gum(mask, line, teeth, outlines):
    """
    The arch's gum onto its teeth: x' = a x + b, y' = c y + d (gum picture -> map).
    Minimises the teeth's centres' squared distance to the ridge's centre line,
    plus a steep cost for any tooth's outline point less than GUM_MARGIN inside
    the gum. Returns (a, b, c, d), the worst centre distance, the least margin.
    """
    dep = depth(mask)
    H, W = mask.shape
    ys, xs = np.nonzero(mask)
    tx = [p[0] for o in outlines for p in o]
    ty = [p[1] for o in outlines for p in o]
    # A start: the gum's box onto the teeth's box, a little bigger.
    gx0, gx1, gy0, gy1 = xs.min(), xs.max(), ys.min(), ys.max()
    a0 = (max(tx) - min(tx) + 80) / (gx1 - gx0)
    c0 = (max(ty) - min(ty) + 80) / (gy1 - gy0)
    x0 = [a0, (min(tx) + max(tx)) / 2 - a0 * (gx0 + gx1) / 2, c0, (min(ty) + max(ty)) / 2 - c0 * (gy0 + gy1) / 2]
    pts = np.array([[x, y] for o in outlines for x, y in o[::3]])

    def margins(p):
        a, b, c, d = p
        gx = np.round((pts[:, 0] - b) / a).astype(int)
        gy = np.round((pts[:, 1] - d) / c).astype(int)
        ok = (gx >= 0) & (gx < W) & (gy >= 0) & (gy < H)
        m = np.full(len(pts), -80.0)
        m[ok] = dep[gy[ok], gx[ok]]
        return m * (a + c) / 2

    def cost(p):
        a, b, c, d = p
        if a <= 0.3 or c <= 0.3:
            return 1e12
        ridge = [(a * x + b, c * y + d) for x, y in line[::3]]
        e = sum(seg_dist(t, ridge) ** 2 for t in teeth)
        short = np.clip(GUM_MARGIN - margins(p), 0, None)
        return e + 400 * float((short ** 2).sum())

    best, _ = nelder_mead(cost, x0, [0.05, 20, 0.05, 20])
    best, _ = nelder_mead(cost, best, [0.02, 5, 0.02, 5])
    a, b, c, d = best
    ridge = [(a * x + b, c * y + d) for x, y in line]
    worst = max(seg_dist(t, ridge) for t in teeth)
    return best, worst, float(margins(best).min())


def gum_picture(rgba, mask, p):
    """The arch's gum, scaled and moved onto the map: (picture, x, y)."""
    a, b, c, d = p
    ys, xs = np.nonzero(mask)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    part = rgba[y0:y1, x0:x1].copy()
    part[~mask[y0:y1, x0:x1]] = 0
    X0, Y0 = math.floor(a * x0 + b), math.floor(c * y0 + d)
    W, H = math.ceil(a * x1 + b) - X0, math.ceil(c * y1 + d) - Y0
    # For each map pixel, where it comes from in the part.
    data = (1 / a, 0, (X0 - b) / a - x0, 0, 1 / c, (Y0 - d) / c - y0)
    pic = Image.fromarray(part, 'RGBA').convert('RGBa').transform((W, H), Image.AFFINE, data, resample=Image.BICUBIC).convert('RGBA')
    return np.array(pic), X0, Y0


def build():
    """Every tooth, both gums, and the layout (see the header). Returns the "32" layout."""
    art = clean(load('Mouthmap_teeth1416.png'), 20000)
    cuts, contacts = {}, {}
    for chain in (UPPER, LOWER):
        chain = [f for f in chain if f in CENTRES]
        # Each arch on its own: the gap between them is around y 620-650.
        half = art.copy()
        if chain[0] in UPPER:
            half[ARCH_SPLIT:] = 0
        else:
            half[:ARCH_SPLIT] = 0
        masks, found = cut(half, CENTRES, chain)
        contacts.update(found)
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
            img[~m[y0:y1, x0:x1] & (keep < 255)] = 0
            ys2, xs2 = np.nonzero(shape)
            cuts[fdi] = (img, shape, int(x0), int(y0), (float(xs2.mean() + x0), float(ys2.mean() + y0)))
    add_wisdom(cuts, single_teeth())

    teeth, full, lines = {}, {}, {}
    for fdi, (img, shape, x0, y0, c) in cuts.items():
        save_png(img, os.path.join(OUT, 'teeth', f'{fdi}@2x.png'), 0.8)
        save_png(img, os.path.join(OUT, 'teeth', f'{fdi}@1x.png'), 0.4)
        H, W = shape.shape
        f = np.zeros((CANVAS, CANVAS), bool)
        f[y0:y0 + H, x0:x0 + W] = shape
        full[fdi] = f
        lines[fdi] = outline(f, c)
        teeth[str(fdi)] = {
            'x': x0, 'y': y0, 'w': W, 'h': H, 'cx': c[0], 'cy': c[1],
            # Outline in the tooth's own box, 0-1.
            'poly': [[round(min(1, max(0, (px - x0) / W)), 3), round(min(1, max(0, (py - y0) / H)), 3)] for px, py in lines[fdi]],
        }
    for w, n in ((18, 17), (28, 27), (38, 37), (48, 47)):
        contacts[tuple(sorted((w, n)))] = meet(full[w], full[n], cuts[w][4], cuts[n][4])

    # The gum, each arch fitted to its teeth.
    rgba, masks, lum = gum_arches()
    gums, ridges = {}, {}
    for arch, chain, mask in (('upper', UPPER, masks[0]), ('lower', LOWER, masks[1])):
        line = crest(mask, lum, arch == 'upper')
        p, worst, least = fit_gum(mask, line, [cuts[f][4] for f in chain], [lines[f] for f in chain])
        print(f'{arch} gum: x {p[0]:.3f} {p[1]:+.0f}, y {p[2]:.3f} {p[3]:+.0f}; '
              f'tooth centres within {worst:.1f} px of the ridge, gum at least {least:.1f} px beyond every tooth')
        assert least >= GUM_MARGIN - 1.5, f'{arch}: a tooth reaches past the gum'
        gums[arch] = gum_picture(rgba, mask, p)
        ridges[arch] = [(p[0] * x + p[1], p[2] * y + p[3]) for x, y in line]

    # The lower arch down, so the two gums keep ARCH_GAP between them.
    (pu, xu, yu), (pl, xl, yl) = gums['upper'], gums['lower']
    gap = 1e9
    for x in range(max(xu, xl), min(xu + pu.shape[1], xl + pl.shape[1])):
        colu = np.nonzero(pu[:, x - xu, 3] > 128)[0]
        coll = np.nonzero(pl[:, x - xl, 3] > 128)[0]
        if len(colu) and len(coll):
            gap = min(gap, (yl + coll.min()) - (yu + colu.max()))
    down = max(0, math.ceil(ARCH_GAP - gap))
    print(f'lower arch moved down {down} px')
    lower = {str(f) for f in LOWER}
    for f, t in teeth.items():
        if f in lower:
            t['y'] += down
            t['cy'] += down
    contacts = {k: (v[0], v[1] + (down if k[0] in LOWER else 0)) for k, v in contacts.items()}
    gums['lower'] = (pl, xl, yl + down)
    ridges['lower'] = [(x, y + down) for x, y in ridges['lower']]

    place_labels(teeth, (UPPER, LOWER))

    # Everything framed with PAD round it: gums, teeth, numbers.
    xs = [g[1] for g in gums.values()] + [t['x'] for t in teeth.values()] + [t['lx'] - LABEL_W / 2 for t in teeth.values()]
    ys = [g[2] for g in gums.values()] + [t['y'] for t in teeth.values()] + [t['ly'] - LABEL_H / 2 for t in teeth.values()]
    xe = [g[1] + g[0].shape[1] for g in gums.values()] + [t['x'] + t['w'] for t in teeth.values()] + [t['lx'] + LABEL_W / 2 for t in teeth.values()]
    ye = [g[2] + g[0].shape[0] for g in gums.values()] + [t['y'] + t['h'] for t in teeth.values()] + [t['ly'] + LABEL_H / 2 for t in teeth.values()]
    ox, oy = PAD - math.floor(min(xs)), PAD - math.floor(min(ys))
    width, height = math.ceil(max(xe)) + ox + PAD, math.ceil(max(ye)) + oy + PAD
    for t in teeth.values():
        t['x'] += ox
        t['y'] += oy
        for k, o in (('cx', ox), ('cy', oy), ('lx', ox), ('ly', oy)):
            t[k] = round(t[k] + o, 1)
    for arch, (pic, x, y) in gums.items():
        save_png(pic, os.path.join(OUT, 'gum', f'{arch}@2x.png'), 0.8)
        save_png(pic, os.path.join(OUT, 'gum', f'{arch}@1x.png'), 0.4)
    return {
        'width': width, 'height': height,
        'gums': {arch: [x + ox, y + oy, pic.shape[1], pic.shape[0]] for arch, (pic, x, y) in gums.items()},
        # The ridge's centre line, fitted (for the preview's debug view and the tests).
        'ridge': {arch: [[round(x + ox, 1), round(y + oy, 1)] for x, y in line[::4]] for arch, line in ridges.items()},
        'teeth': teeth,
        'contacts': {f'{a}-{b}': [round(p[0] + ox, 1), round(p[1] + oy, 1)] for (a, b), p in contacts.items()},
    }


def main():
    l32 = build()
    # 28: the same places without the wisdom teeth.
    l28 = {
        **l32,
        'teeth': {f: t for f, t in l32['teeth'].items() if int(f) not in WISDOM},
        'contacts': {k: v for k, v in l32['contacts'].items() if not any(int(f) in WISDOM for f in k.split('-'))},
    }
    layouts = {'28': l28, '32': l32}
    with open(os.path.join(OUT, 'layout.json'), 'w', encoding='utf-8') as f:
        json.dump(layouts, f, separators=(',', ':'))
    # A preview of each layout, to look at (not used by the app).
    for name, L in layouts.items():
        prev = Image.new('RGBA', (L['width'], L['height']), (255, 255, 255, 255))
        for arch, (x, y, w, h) in L['gums'].items():
            prev.alpha_composite(Image.open(os.path.join(OUT, 'gum', f'{arch}@2x.png')).resize((w, h)), (x, y))
        for fdi, t in L['teeth'].items():
            prev.alpha_composite(Image.open(os.path.join(OUT, 'teeth', f'{fdi}@2x.png')).resize((t['w'], t['h'])), (t['x'], t['y']))
        prev.convert('RGB').save(os.path.join(SRC, f'mouthmap-preview-{name}.png'))
    print('ok', {k: len(v['teeth']) for k, v in layouts.items()}, f"{l32['width']} x {l32['height']}")


if __name__ == '__main__':
    main()
