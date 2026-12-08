/**
 * Small picture helpers for My Pet, on plain float arrays (straight alpha,
 * 0..1, RGBA), so the clean-up gives the same numbers as the Python tool it
 * was ported from (tools/mypet). No Phaser here: this runs in the pet maker.
 */

export interface Img {
  w: number;
  h: number;
  /** RGBA, straight (not premultiplied) alpha, 0..1 */
  d: Float32Array;
}

export function blank(w: number, h: number): Img {
  return { w, h, d: new Float32Array(w * h * 4) };
}

export function fromImageData(id: ImageData): Img {
  const d = new Float32Array(id.data.length);
  for (let i = 0; i < d.length; i++) d[i] = id.data[i] / 255;
  return { w: id.width, h: id.height, d };
}

export function toImageData(im: Img): ImageData {
  const out = new ImageData(im.w, im.h);
  for (let i = 0; i < im.d.length; i++) out.data[i] = Math.max(0, Math.min(255, Math.round(im.d[i] * 255)));
  return out;
}

export function toCanvas(im: Img): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = im.w;
  cv.height = im.h;
  cv.getContext('2d')!.putImageData(toImageData(im), 0, 0);
  return cv;
}

/** A canvas as a file: WebP where the phone can write it (Android, Chrome), PNG where it can't (iPhone). */
export function canvasBlob(cv: HTMLCanvasElement, type = 'image/webp', quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve(b) : reject(new Error('picture could not be saved'))), type, quality));
}

export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${src}`));
    img.src = src;
  });
}

export function imageToImg(img: CanvasImageSource & { width: number; height: number }): Img {
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  return fromImageData(g.getImageData(0, 0, cv.width, cv.height));
}

export async function loadImg(src: string): Promise<Img> {
  return imageToImg(await loadHtmlImage(src));
}

/** A part of a picture (x, y, w, h); outside is transparent. */
export function crop(im: Img, x: number, y: number, w: number, h: number): Img {
  const out = blank(w, h);
  for (let j = 0; j < h; j++) {
    const sy = y + j;
    if (sy < 0 || sy >= im.h) continue;
    for (let i = 0; i < w; i++) {
      const sx = x + i;
      if (sx < 0 || sx >= im.w) continue;
      const s = (sy * im.w + sx) * 4;
      const o = (j * w + i) * 4;
      out.d[o] = im.d[s];
      out.d[o + 1] = im.d[s + 1];
      out.d[o + 2] = im.d[s + 2];
      out.d[o + 3] = im.d[s + 3];
    }
  }
  return out;
}

/** Copies src into dst at (x, y), replacing what was there. */
export function paste(dst: Img, src: Img, x: number, y: number): void {
  for (let j = 0; j < src.h; j++) {
    const dy = y + j;
    if (dy < 0 || dy >= dst.h) continue;
    for (let i = 0; i < src.w; i++) {
      const dx = x + i;
      if (dx < 0 || dx >= dst.w) continue;
      const s = (j * src.w + i) * 4;
      const o = (dy * dst.w + dx) * 4;
      dst.d[o] = src.d[s];
      dst.d[o + 1] = src.d[s + 1];
      dst.d[o + 2] = src.d[s + 2];
      dst.d[o + 3] = src.d[s + 3];
    }
  }
}

/** src drawn over dst (straight alpha), in place on dst. Same as rig.over in the Python tool. */
export function over(dst: Img, src: Img): void {
  const a = dst.d;
  const b = src.d;
  for (let i = 0; i < a.length; i += 4) {
    const sa = b[i + 3];
    if (sa <= 0) continue;
    const da = a[i + 3];
    const oa = sa + da * (1 - sa);
    for (let c = 0; c < 3; c++) a[i + c] = oa > 0 ? (b[i + c] * sa + a[i + c] * da * (1 - sa)) / oa : 0;
    a[i + 3] = oa;
  }
}

/** Pixel (x, y) of the result shows the source at (ox + s*x, oy + s*y), bilinear, premultiplied. */
export function warp(im: Img, w: number, h: number, s: number, ox: number, oy: number): Img {
  const out = blank(w, h);
  const W = im.w;
  const H = im.h;
  const d = im.d;
  for (let j = 0; j < h; j++) {
    const fy = oy + s * j;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    for (let i = 0; i < w; i++) {
      const fx = ox + s * i;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let k = 0; k < 4; k++) {
        const xx = x0 + (k & 1);
        const yy = y0 + (k >> 1);
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const wt = (k & 1 ? tx : 1 - tx) * (k >> 1 ? ty : 1 - ty);
        const p = (yy * W + xx) * 4;
        const pa = d[p + 3] * wt;
        r += d[p] * pa;
        g += d[p + 1] * pa;
        b += d[p + 2] * pa;
        a += pa;
      }
      const o = (j * w + i) * 4;
      if (a > 1e-6) {
        out.d[o] = r / a;
        out.d[o + 1] = g / a;
        out.d[o + 2] = b / a;
      }
      out.d[o + 3] = a;
    }
  }
  return out;
}

/** Half size: every 2 x 2 block averaged (premultiplied), the game size of a 2x cell. */
export function half(im: Img): Img {
  const w = Math.floor(im.w / 2);
  const h = Math.floor(im.h / 2);
  const out = blank(w, h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let k = 0; k < 4; k++) {
        const p = ((2 * j + (k >> 1)) * im.w + 2 * i + (k & 1)) * 4;
        const pa = im.d[p + 3];
        r += im.d[p] * pa;
        g += im.d[p + 1] * pa;
        b += im.d[p + 2] * pa;
        a += pa;
      }
      const o = (j * w + i) * 4;
      if (a > 1e-6) {
        out.d[o] = r / a;
        out.d[o + 1] = g / a;
        out.d[o + 2] = b / a;
      }
      out.d[o + 3] = a / 4;
    }
  }
  return out;
}

/** Double size, bilinear (for the picture the model gets: cells at 2x). */
export function double(im: Img): Img {
  // pixel centers: result pixel i shows source (i + 0.5) / 2 - 0.5
  return warp(im, im.w * 2, im.h * 2, 0.5, -0.25, -0.25);
}

/** Any size, bilinear: for a returned picture that came back at another size. */
export function resize(im: Img, w: number, h: number): Img {
  const sx = im.w / w;
  const sy = im.h / h;
  if (Math.abs(sx - sy) < 1e-6) return warp(im, w, h, sx, (sx - 1) / 2, (sy - 1) / 2);
  // different scales across and down: do it through a canvas
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(toCanvas(im), 0, 0, w, h);
  return fromImageData(g.getImageData(0, 0, w, h));
}

/** Pictures side by side, left to right (a pose's strip from its cells). */
export function strip(cells: Img[]): Img {
  const w = cells.reduce((n, c) => n + c.w, 0);
  const h = Math.max(...cells.map((c) => c.h));
  const out = blank(w, h);
  let x = 0;
  for (const c of cells) {
    paste(out, c, x, 0);
    x += c.w;
  }
  return out;
}

/** Yields to the browser so the progress line can redraw during long work. */
export function breathe(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}
