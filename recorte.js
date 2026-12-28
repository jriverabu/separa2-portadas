// Recorte de la persona dentro del navegador con MODNet (Apache-2.0) y onnxruntime-web (MIT).
// La foto nunca sale del equipo.
import { lienzo } from "./componer.js";
let sesion;
function abrirTrabajador() {
  const w = new Worker(new URL("./trabajador.js", import.meta.url), { type: "module" }), esperas = new Map(); let n = 0;
  const fallar = m => { for (const [, e] of esperas) e.mal(new Error(m)); esperas.clear(); };
  w.onmessage = ({ data }) => { const e = esperas.get(data.id); esperas.delete(data.id); if (e) data.error ? e.mal(new Error(data.error)) : e.bien(data.a); };
  w.onerror = e => fallar(e.message || "Falló el motor de recorte");
  return {
    pedir(m) {
      const id = ++n;
      return new Promise((bien, mal) => {
        esperas.set(id, { bien, mal }); w.postMessage({ id, ...m });
      });
    },
    cerrar: () => w.terminate(),
  };
}
export function cargarModelo() {
  return sesion ??= (async () => {
    const r = await fetch(new URL("./modelo/modnet.onnx", import.meta.url));
    if (!r.ok) throw new Error("No se pudo cargar el modelo de recorte");
    const modelo = new Uint8Array(await r.arrayBuffer());
    const t = abrirTrabajador();
    try { await t.pedir({ modelo }); } catch (e) { t.cerrar(); throw e; }
    return t;
  })().catch(e => { sesion = undefined; throw e; });
}

export async function mascara(foto) {
  const motor = await cargarModelo();
  const k = 512 / Math.min(foto.width, foto.height), m = v => Math.max(32, Math.round(v * k / 32) * 32), w = m(foto.width), h = m(foto.height);
  const cv = lienzo(w, h), c = cv.getContext("2d", { willReadFrequently: true });
  c.imageSmoothingQuality = "high"; c.drawImage(foto, 0, 0, w, h);
  const d = c.getImageData(0, 0, w, h).data, x = new Float32Array(3 * w * h);
  for (let i = 0; i < w * h; i++) for (let q = 0; q < 3; q++) x[q * w * h + i] = d[i * 4 + q] / 127.5 - 1;
  return ampliar(await motor.pedir({ x, dims: [1, 3, h, w] }), w, h, foto.width, foto.height);
}

function ampliar(a, w, h, W, H) {
  const o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + .5) * h / H - .5)), y0 = fy | 0, y1 = Math.min(h - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + .5) * w / W - .5)), x0 = fx | 0, x1 = Math.min(w - 1, x0 + 1), tx = fx - x0;
      o[y * W + x] = (a[y0 * w + x0] * (1 - tx) + a[y0 * w + x1] * tx) * (1 - ty) + (a[y1 * w + x0] * (1 - tx) + a[y1 * w + x1] * tx) * ty;
    }
  }
  return o;
}

/** Deja solo la figura más grande: descarta gente u objetos sueltos del fondo. */
export function soloLaMayor(a, w, h) {
  const et = new Int32Array(w * h), pila = new Int32Array(w * h); let n = 0, mejor = 0, area = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] <= .05 || et[i]) continue;
    let p = 0, t = 0; n++; pila[p++] = i; et[i] = n;
    while (p) {
      const j = pila[--p], x = j % w; t++;
      if (x > 0 && !et[j - 1] && a[j - 1] > .05) { et[j - 1] = n; pila[p++] = j - 1; }
      if (x < w - 1 && !et[j + 1] && a[j + 1] > .05) { et[j + 1] = n; pila[p++] = j + 1; }
      if (j >= w && !et[j - w] && a[j - w] > .05) { et[j - w] = n; pila[p++] = j - w; }
      if (j < w * (h - 1) && !et[j + w] && a[j + w] > .05) { et[j + w] = n; pila[p++] = j + w; }
    }
    if (t > area) { area = t; mejor = n; }
  }
  if (area < w * h * .01) return null;
  return a.map((v, i) => et[i] === mejor ? v : 0);
}

function difuminar(src, w, h, r) {
  const R = r >> 1, t = new Float32Array(w * h), o = new Float32Array(w * h), lim = (v, m) => v < 0 ? 0 : v > m ? m : v;
  for (let y = 0; y < h; y++) {
    let s = 0; const f = y * w;
    for (let i = -R; i <= R; i++) s += src[f + lim(i, w - 1)];
    for (let x = 0; x < w; x++) { t[f + x] = s / r; s += src[f + lim(x + R + 1, w - 1)] - src[f + lim(x - R, w - 1)]; }
  }
  const s = new Float64Array(w);
  for (let i = -R; i <= R; i++) { const f = lim(i, h - 1) * w; for (let x = 0; x < w; x++) s[x] += t[f + x]; }
  for (let y = 0; y < h; y++) {
    const f = y * w, a = lim(y + R + 1, h - 1) * w, b = lim(y - R, h - 1) * w;
    for (let x = 0; x < w; x++) { o[f + x] = s[x] / r; s[x] += t[a + x] - t[b + x]; }
  }
  return o;
}

/** PNG de la persona, quitando del pelo el color del fondo original (blur fusion). */
export function recortar(foto, a) {
  const w = foto.width, h = foto.height, n = w * h, cv = lienzo(w, h), c = cv.getContext("2d");
  c.drawImage(foto, 0, 0);
  const im = c.getImageData(0, 0, w, h), d = im.data;
  const ba = [91, 7].map(r => difuminar(a, w, h, r));
  for (let q = 0; q < 3; q++) {
    const I = new Float32Array(n); for (let i = 0; i < n; i++) I[i] = d[i * 4 + q] / 255;
    let F = I, B = I;
    [91, 7].forEach((r, v) => {
      const fa = difuminar(F.map((x, i) => x * a[i]), w, h, r), fb = difuminar(B.map((x, i) => x * (1 - a[i])), w, h, r), F2 = new Float32Array(n), B2 = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const f = fa[i] / (ba[v][i] + 1e-5), b = fb[i] / (1 - ba[v][i] + 1e-5);
        B2[i] = b; F2[i] = Math.min(1, Math.max(0, f + a[i] * (I[i] - a[i] * f - (1 - a[i]) * b)));
      }
      F = F2; B = B2;
    });
    for (let i = 0; i < n; i++) if (a[i] <= .99) d[i * 4 + q] = Math.round(F[i] * 255);
  }
  for (let i = 0; i < n; i++) d[i * 4 + 3] = Math.round(a[i] * 255);
  c.putImageData(im, 0, 0);
  return cv;
}
