# Ghirlande del bigliettino: da disegni a inchiostro (su carta bianca) a maschere WebP trasparenti 1000 × 1500 (2:3).
# Conta solo la forma: in pagina l'immagine fa da maschera e prende il "Colore della ghirlanda".
# Uso: python3 scripts/assets/garlands.py <cartella_sorgenti> public/assets/templates/classic
#   sorgenti attese: ramo.jpg limoni.jpg ortensie.jpg corona-limoni.jpg barocca.jpg nastro.jpg
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

W, H = 1000, 1500


def ink_alpha(path):
    """Immagine RGBA: inchiostro scuro opaco, carta trasparente (anche con texture leggera)."""
    g = Image.open(path).convert("L")
    bg = np.asarray(g.filter(ImageFilter.MedianFilter(31)), dtype=np.float32)   # la carta, senza le linee sottili
    a = np.asarray(g, dtype=np.float32)
    diff = np.clip(bg - a - 6, 0, None)
    ink = max(np.percentile(diff, 99.7), 60)                # quanto è scuro l'inchiostro di questo disegno
    dark = diff / (ink * 0.8)
    alpha = (np.clip(dark, 0, 1) ** 0.85 * 255).astype(np.uint8)
    rgba = np.zeros((*alpha.shape, 4), np.uint8)
    rgba[..., :3] = (60, 40, 32)
    rgba[..., 3] = alpha
    return Image.fromarray(rgba, "RGBA")


def bands(img, min_gap=60):
    """Ritagli delle fasce orizzontali di disegno (es. ramo sopra + ramo sotto)."""
    a = np.asarray(img)[..., 3] > 60
    rows = a.sum(1) > 2
    out, s, gap = [], None, 0
    for i, v in enumerate(rows):
        if v:
            if s is None:
                s = i
            gap = 0
        elif s is not None:
            gap += 1
            if gap > min_gap:
                out.append((s, i - gap + 1)); s = None
    if s is not None:
        out.append((s, len(rows)))
    res = []
    for y0, y1 in out:
        if y1 - y0 < 20:
            continue
        part = img.crop((0, y0, img.width, y1))
        res.append(part.crop(bbox(part)))
    return res


def bbox(img):
    """Riquadro del solo inchiostro deciso (ignora la grana della carta)."""
    return img.getchannel("A").point(lambda v: 255 if v > 50 else 0).getbbox()


def place(board, part, width, cy):
    k = width / part.width
    p = part.resize((round(part.width * k), round(part.height * k)), Image.LANCZOS)
    board.alpha_composite(p, ((W - p.width) // 2, round(cy - p.height / 2)))


def swags(src, top_w=960, bot_w=760):
    """Ramo grande sopra i nomi, ramo piccolo sotto la data."""
    top, bot = bands(ink_alpha(src))[:2]
    b = Image.new("RGBA", (W, H))
    place(b, top, top_w, 70 + top.height * top_w / top.width / 2)
    place(b, bot, bot_w, H - 70 - bot.height * bot_w / bot.width / 2)
    return b


def single_top_bottom(src, top_w=960, bot_w=600):
    """Un solo motivo: grande sopra, ripetuto più piccolo sotto (stesso verso)."""
    part = bands(ink_alpha(src))[0]
    b = Image.new("RGBA", (W, H))
    place(b, part, top_w, 60 + part.height * top_w / part.width / 2)
    place(b, part, bot_w, H - 50 - part.height * bot_w / part.width / 2)
    return b


def frame(src, pad=12):
    """Cornice o corona intera: riempie la tavola mantenendo le proporzioni."""
    img = ink_alpha(src)
    img = img.crop(bbox(img))
    k = min((W - 2 * pad) / img.width, (H - 2 * pad) / img.height)
    img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
    b = Image.new("RGBA", (W, H))
    b.alpha_composite(img, ((W - img.width) // 2, (H - img.height) // 2))
    return b


JOBS = {
    "garland-ramo.webp": ("ramo.jpg", swags),
    "garland-limoni.webp": ("limoni.jpg", swags),
    "garland-ortensie.webp": ("ortensie.jpg", single_top_bottom),
    "garland-corona-limoni.webp": ("corona-limoni.jpg", frame),
    "garland-barocca.webp": ("barocca.jpg", frame),
    "garland-nastro.webp": ("nastro.jpg", frame),
}

if __name__ == "__main__":
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    for out, (name, fn) in JOBS.items():
        img = fn(src / name)
        img.save(dst / out, "WEBP", quality=82, alpha_quality=90, method=6)
        print(out, (dst / out).stat().st_size // 1024, "KB")
