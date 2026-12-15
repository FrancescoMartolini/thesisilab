# Toglie il fondo bianco collegato ai bordi (flood fill) e ritaglia. Uso: cutout.py in.jpg out.webp [soglia] [ritaglia:1|0]
import sys, numpy as np, cv2
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
thr = int(sys.argv[3]) if len(sys.argv) > 3 else 244
crop = (sys.argv[4] != "0") if len(sys.argv) > 4 else True
a = np.array(Image.open(src).convert("RGB"))
h, w = a.shape[:2]
white = (a.min(axis=2) >= thr).astype(np.uint8) * 255
ff = white.copy(); mask = np.zeros((h + 2, w + 2), np.uint8)
for y in range(0, h, 7):
    for x in (0, w - 1):
        if ff[y, x] == 255: cv2.floodFill(ff, mask, (x, y), 128)
for x in range(0, w, 7):
    for y in (0, h - 1):
        if ff[y, x] == 255: cv2.floodFill(ff, mask, (x, y), 128)
bg = (ff == 128).astype(np.float32)
# bordo morbido: nei pixel di confine l'opacità segue quanto il pixel si allontana dal bianco
ring = cv2.dilate(bg, np.ones((3, 3), np.uint8)) - cv2.erode(bg, np.ones((3, 3), np.uint8))
soft = np.clip((255 - a.min(axis=2).astype(np.float32)) / (255 - 215), 0, 1)
alpha = np.where(ring > 0, soft, 1 - bg)
alpha = cv2.GaussianBlur(alpha, (0, 0), 0.5)
out = np.dstack([a, (alpha * 255).astype(np.uint8)])
if crop:
    ys, xs = np.where(alpha > 0.5); out = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
Image.fromarray(out, "RGBA").save(dst, quality=90)
print(dst, out.shape[1], out.shape[0])
