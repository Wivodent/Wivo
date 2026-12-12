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

Nothing is measured for the colour: the teeth are drawn the same on every
face, through the display brightness (shared/smile/shade.ts displayLab).

The file's "tune" (the calibration screen's, npm run smile:calibrate: one
setting for all faces, a group's, a face's own; relative to each mouth box,
shared/smile/tune.ts) and "display" (the display brightness, set on the
same screen) are kept exactly as they are. A file still in the first form
(a pixel tune on each face) is turned into the relative form by the
calibration screen (config/smileCalibrate.ts migrateFacesJson): run that
once before this script, or the old per-face values are lost.

Needs Pillow (with WebP) and numpy. Run again when the faces change; the
JSON is committed.
"""
import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, 'src', 'renderer', 'src', 'assets', 'smile', 'faces')
OUT = os.path.join(DIR, 'faces.json')
NO_TUNE = {'scale': 100, 'x': 0, 'y': 0, 'lip': 0}
DEFAULT_DISPLAY = {'lift': 40}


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


def main():
    tune = {'all': dict(NO_TUNE), 'groups': {}, 'faces': {}}
    display = dict(DEFAULT_DISPLAY)
    if os.path.exists(OUT):
        with open(OUT, encoding='utf8') as f:
            old = json.load(f)
        if 'tune' not in old and any('tune' in f for f in old.get('faces', {}).values()):
            raise SystemExit('faces.json is in the first form: start npm run smile:calibrate once (it migrates it), then run this again.')
        tune = old.get('tune') or tune
        display = old.get('display') or display
    faces = {}
    for name in sorted(f[:-5] for f in os.listdir(DIR) if f.endswith('.webp')):
        img = np.asarray(Image.open(os.path.join(DIR, name + '.webp')).convert('RGBA'))
        mouth = mouth_of(img[..., 3])
        faces[name] = {'mouth': mouth}
        print(name, mouth)
    with open(OUT, 'w', encoding='utf8', newline='\n') as f:
        # Whole numbers without ".0": the calibration screen writes the file as JavaScript does, so a save changes only its face.
        json.dump(plain({'size': 512, 'tune': tune, 'display': display, 'faces': faces}), f, indent=2)
        f.write('\n')
    print('faces', len(faces))


if __name__ == '__main__':
    main()
