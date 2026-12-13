# Fénytérkép (.npy, lineáris, lebegőpontos) → JPG.
# Kódolás: v_jpg = (v / SKÁLA) ^ (1/2.2) — a böngészőben sRGB-textúraként
# olvasva visszakapjuk a v / SKÁLA lineáris értéket; a SKÁLA-t kiírjuk,
# ezt kell a lightMapIntensity-be tenni (js/avatar3d/hangout.js).
#   python tools/blender/lm_encode.py <lm.npy> <ki.jpg> [elmosás-sugár]
import sys
import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
blur = float(sys.argv[3]) if len(sys.argv) > 3 else 1.2
a = np.load(src).astype(np.float32)
a = a[::-1]                                  # Blender: alulról felfelé; glTF UV: felülről
scale = float(np.percentile(a, 99.7)) * 1.05
enc = np.clip(a / scale, 0, 1) ** (1 / 2.2)
im = Image.fromarray((enc * 255 + .5).astype(np.uint8), 'RGB')
if blur > 0: im = im.filter(ImageFilter.GaussianBlur(blur))
im.save(out, quality=90, optimize=True)
print('SCALE', round(scale, 4))
