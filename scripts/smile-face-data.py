"""
Smile preview (S1, S2; Kevin 2026-12-04): measure each face once and write
src/renderer/src/assets/smile/faces/faces.json, next to the pictures.

  python scripts/smile-face-data.py

For each <name>.webp made by scripts/smile-faces.py (512 x 512, the mouth
transparent):

  mouth   the mouth opening, from the picture's own transparent hole: its left
          and right corners, and the upper and lower lip at the middle. The
          teeth are placed by each face's own box (centre, width, lip line),
          never by shared numbers.
  sclera  the white of the eyes: CIELAB (D65) of the brightest low-chroma
          pixels in the eye band. A1 is drawn a little below its lightness, in
          the photo's white balance (shared/smile/shade.ts faceShadeLab).
The file's "tune" (the calibration screen's, npm run smile:calibrate:
one setting for all faces, a group's, a face's own; relative to each mouth
box, shared/smile/tune.ts) is kept exactly as it is. A file still in the
first form (a pixel tune on each face) is turned into the relative form by
the calibration screen (config/smileCalibrate.ts migrateFacesJson): run
that once before this script, or the old per-face values are lost.

Needs Pillow (with WebP) and numpy. Run again when the faces change; the
JSON is committed.
"""
import json
import os

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, 'src', 'renderer', 'src', 'assets', 'smile', 'faces')
OUT = os.path.join(DIR, 'faces.json')
NO_TUNE = {'scale': 100, 'x': 0, 'y': 0, 'lip': 0}


def srgb_to_lab(rgb):
    c = rgb.astype(np.float64) / 255.0
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    m = np.array([[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]])
    xyz = lin @ m.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], axis=-1)


def mouth_of(alpha):
    hole = alpha < 128
    ys, xs = np.nonzero(hole[180:440, 80:440])
    ys, xs = ys + 180, xs + 80
    left, right = int(xs.min()), int(xs.max())
    mid = (left + right) / 2
    col = ys[np.abs(xs - mid) <= 3]
    return {'left': float(left), 'right': float(right), 'top': float(col.min()), 'bottom': float(col.max())}


def plain(v):
    if isinstance(v, dict):
        return {k: plain(x) for k, x in v.items()}
    if isinstance(v, float) and v.is_integer():
        return int(v)
    return v


def sclera_of(rgb, mouth_top):
    """The eye band: above the nose, inside the face. The brightest low-chroma pixels there are the sclera."""
    y1 = int(max(40, mouth_top - 150))
    band = srgb_to_lab(rgb[0:y1, 70:442])
    L, a, b = band[..., 0], band[..., 1], band[..., 2]
    chroma = np.hypot(a, b)
    # A catchlight is a bright dot inside the dark pupil and iris: its surroundings are dark. The sclera's are not.
    around = np.asarray(Image.fromarray(np.clip(L * 2.55, 0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(4)), dtype=np.float64) / 2.55
    cand = (L > 55) & (chroma < 16) & (around > 42)
    n = int(cand.sum())
    if n < 25:
        return None, n
    Ls = L[cand]
    # The white of the eye where the light falls on it (most of it is in the lids' shade): its brightest few per cent.
    top = Ls >= np.percentile(Ls, 85)
    return {
        'L': round(float(np.percentile(Ls, 97)), 1),
        'a': round(float(np.median(a[cand][top])), 1),
        'b': round(float(np.median(b[cand][top])), 1),
    }, n


def main():
    tune = {'all': dict(NO_TUNE), 'groups': {}, 'faces': {}}
    if os.path.exists(OUT):
        with open(OUT, encoding='utf8') as f:
            old = json.load(f)
        if 'tune' not in old and any('tune' in f for f in old.get('faces', {}).values()):
            raise SystemExit('faces.json is in the first form: start npm run smile:calibrate once (it migrates it), then run this again.')
        tune = old.get('tune') or tune
    faces = {}
    for name in sorted(f[:-5] for f in os.listdir(DIR) if f.endswith('.webp')):
        img = np.asarray(Image.open(os.path.join(DIR, name + '.webp')).convert('RGBA'))
        mouth = mouth_of(img[..., 3])
        sclera, n = sclera_of(img[..., :3], mouth['top'])
        if sclera is None:
            print('no sclera found, the default is used:', name, n)
        faces[name] = {'mouth': mouth, 'sclera': sclera}
        print(name, mouth, sclera, n)
    with open(OUT, 'w', encoding='utf8', newline='\n') as f:
        # Whole numbers without ".0": the calibration screen writes the file as JavaScript does, so a save changes only its face.
        json.dump(plain({'size': 512, 'tune': tune, 'faces': faces}), f, indent=2)
        f.write('\n')
    print('faces', len(faces))


if __name__ == '__main__':
    main()
