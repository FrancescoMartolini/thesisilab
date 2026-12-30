// Ridimensiona e comprime un'immagine nel browser prima dell'upload (lato lungo max 1800 px, ~1 MB).
const MAX_BYTES = 1.4 * 1024 * 1024;

export async function prepareImage(file) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp|heic)$/i.test(file.name)) {
    throw new Error("Formato non supportato: usa JPG, PNG o WebP.");
  }
  const bmp = await loadBitmap(file);
  let side = 1800;
  for (let i = 0; i < 5; i++) {
    const scale = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
    let blob = await toBlob(canvas, "image/webp", 0.86);
    if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, file.type === "image/png" ? "image/png" : "image/jpeg", 0.86);
    if (blob && blob.size <= MAX_BYTES) return blob;
    side = Math.round(side * 0.75);
  }
  throw new Error("Immagine troppo pesante anche dopo la compressione.");
}

/** Favicon: PNG quadrato 256 × 256 con lo sfondo trasparente; un logo non quadrato viene centrato, mai tagliato. */
export async function prepareFavicon(file) {
  if (file.type !== "image/png" && !/\.png$/i.test(file.name)) throw new Error("Per la favicon serve un file PNG.");
  const bmp = await loadBitmap(file);
  const S = 256, k = S / Math.max(bmp.width, bmp.height), w = bmp.width * k, h = bmp.height * k;
  const canvas = Object.assign(document.createElement("canvas"), { width: S, height: S });
  const g = canvas.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, (S - w) / 2, (S - h) / 2, w, h);
  const blob = await toBlob(canvas, "image/png");
  if (!blob) throw new Error("Non riesco a preparare la favicon.");
  return blob;
}

const toBlob = (c, type, q) => new Promise((r) => c.toBlob(r, type, q));

async function loadBitmap(file) {
  if ("createImageBitmap" in window) {
    try { return await createImageBitmap(file); } catch { /* ripiega su <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error("Non riesco a leggere questa immagine.");
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
