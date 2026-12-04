"""
Smile preview v1 (docs/PLAN-SMILE-PREVIEW.md): the 36 illustrated faces made
small for the app.

  python scripts/smile-faces.py <folder with the 1254x1254 PNGs>

For each {female|male}-{40|65}-tone{1-6}[-beard].png it writes
src/renderer/src/assets/smile/faces/<name>.webp: the lower face cropped to a
square around the mouth, 512 x 512, with the mouth interior (the solid black
area, max RGB < 40, connected to the mouth's centre) made transparent and
its edge feathered over about 1.5 px, so the teeth drawn behind show through.
It also writes src/renderer/src/components/TreatmentPlan/smile/faces.gen.ts:
each face's mouth opening in the 512 x 512 picture (left, right, the upper
lip's line at the middle, the lower lip's), which places the teeth.

The pictures are illustrations made with an image generator (Kevin,
2026-12-04), shown with the label "AI-generated illustration, not a shade
match". They are not patients and not stored on any patient.

Needs Pillow (with WebP) and numpy. Run again only when the source faces
change; the outputs are committed.
"""
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src', 'renderer', 'src', 'assets', 'smile', 'faces')
GEN = os.path.join(ROOT, 'src', 'renderer', 'src', 'components', 'TreatmentPlan', 'smile', 'faces.gen.ts')

SIZE = 512
# The crop in the 1254 x 1254 source: eyes to chin, the mouth in the lower middle.
CROP = (285, 380, 985, 1080)  # x0, y0, x1, y1 (700 x 700)
# Where the mouth is expected (source pixels): the hole is searched for here.
BOX = (400, 680, 870, 900)
CENTRE = (635, 787)


def mouth_hole(a):
    mx = a[:, :, :3].max(axis=2)
    x0, y0, x1, y1 = BOX
    dark = mx[y0:y1, x0:x1] < 40
    ys, xs = np.nonzero(dark)
    if len(ys) == 0:
        raise SystemExit('no mouth found')
    cy, cx = CENTRE[1] - y0, CENTRE[0] - x0
    i = int(((ys - cy) ** 2 + (xs - cx) ** 2).argmin())
    seen = np.zeros_like(dark)
    seen[ys[i], xs[i]] = True
    q = deque([(ys[i], xs[i])])
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < dark.shape[0] and 0 <= nx < dark.shape[1] and dark[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))
    full = np.zeros(mx.shape, bool)
    full[y0:y1, x0:x1] = seen
    return full


def main(src):
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(os.path.dirname(GEN), exist_ok=True)
    names = sorted(f[:-4] for f in os.listdir(src) if f.endswith('.png'))
    rows = []
    scale = SIZE / (CROP[2] - CROP[0])
    for name in names:
        img = Image.open(os.path.join(src, name + '.png')).convert('RGB')
        a = np.asarray(img)
        hole = mouth_hole(a)
        # One pixel more, so no dark fringe stays on the lips' inner edge.
        mask = Image.fromarray((hole * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))
        face = img.crop(CROP).resize((SIZE, SIZE), Image.LANCZOS)
        m = mask.crop(CROP).resize((SIZE, SIZE), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.8))
        alpha = Image.fromarray(255 - np.asarray(m))
        face.putalpha(alpha)
        face.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=80, method=6)
        ys, xs = np.nonzero(hole)
        mid = int(round((xs.min() + xs.max()) / 2))
        col = ys[np.abs(xs - mid) <= 3]
        px = lambda v, o: round((v - o) * scale, 1)
        rows.append((name, px(xs.min(), CROP[0]), px(xs.max(), CROP[0]), px(col.min(), CROP[1]), px(col.max(), CROP[1])))
    with open(GEN, 'w', encoding='utf8', newline='\n') as f:
        f.write('/**\n * Made by scripts/smile-faces.py: do not edit. Each face\'s mouth opening in\n')
        f.write(' * its %d x %d picture (src/renderer/src/assets/smile/faces): left and right\n' % (SIZE, SIZE))
        f.write(' * corners, the upper and the lower lip at the middle.\n */\n')
        f.write('export const FACE_SIZE = %d\n\n' % SIZE)
        f.write('export interface FaceMouth { left: number; right: number; top: number; bottom: number }\n\n')
        f.write('export const FACE_MOUTHS: Record<string, FaceMouth> = {\n')
        for r in rows:
            f.write("  '%s': { left: %s, right: %s, top: %s, bottom: %s },\n" % r)
        f.write('}\n')
    print('faces', len(rows))


if __name__ == '__main__':
    main(sys.argv[1])
