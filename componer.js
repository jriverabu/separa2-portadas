import { OPAC_A, COMILLAS } from "./datos.js";
export const W = 1080, H = 1920;
const NEGRA = 129.71, FINA = 96.96, COMILLA = 138.73, SALTO = 110, SALTO_FINA = 79.3, ANCHO_MAX = 951, TOPE = 610;
const OPAC_Y = [0, 20, 120, 220, 320, 420, 520, 620, 720, 820, 920, 1020, 1120, 1220, 1320, 1420, 1520, 1620, 1720, 1820, 1919];

export const lienzo = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

const interp = (x, xs, ys) => {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
};

let degradado;
function capaDegradado() {
  if (degradado) return degradado;
  degradado = lienzo(W, H);
  const c = degradado.getContext("2d"), im = c.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const t = (y + .5) / H, p = [0, 1373 / 4096];
    const px = [interp(t, p, [251, 199]), interp(t, p, [190, 122]), interp(t, p, [179, 201]), interp(y, OPAC_Y, OPAC_A) * 255];
    for (let x = 0; x < W; x++) im.data.set(px, (y * W + x) * 4);
  }
  c.putImageData(im, 0, 0);
  return degradado;
}

const fuente = (peso, px) => `${peso} ${px}px Poppins`;
function posiciones(c, txt, px, track) {
  const l = [...txt], xs = []; let x = 0;
  l.forEach((ch, i) => {
    xs.push(x);
    if (i + 1 < l.length) x += c.measureText(ch + l[i + 1]).width - c.measureText(l[i + 1]).width + track * px;
  });
  return { l, xs, ancho: l.length ? x + c.measureText(l[l.length - 1]).width : 0 };
}
function medir(c, txt, peso, px, track) { c.font = fuente(peso, px); return posiciones(c, txt, px, track).ancho; }
function linea(c, txt, peso, px, track, base) {
  c.font = fuente(peso, px);
  const { l, xs, ancho } = posiciones(c, txt, px, track), x0 = W / 2 - ancho / 2;
  let izq = Infinity, der = -Infinity;
  l.forEach((ch, i) => {
    c.fillText(ch, x0 + xs[i], base);
    const m = c.measureText(ch);
    if (ch !== " ") { izq = Math.min(izq, x0 + xs[i] - m.actualBoundingBoxLeft); der = Math.max(der, x0 + xs[i] + m.actualBoundingBoxRight); }
  });
  return [izq, der];
}
function comilla(c, cual, px, centro, base) {
  const q = COMILLAS[cual], k = px / COMILLAS.em;
  c.save(); c.translate(centro - q.ancho * k / 2, base); c.scale(k, -k); c.fill(new Path2D(q.d)); c.restore();
}

function repartir(c, titulo, maximo) {
  if (titulo.includes("\n")) return titulo.split("\n").map(s => s.trim()).filter(Boolean);
  const p = titulo.split(/\s+/).filter(Boolean);
  for (let n = 1; n <= Math.min(p.length, 4); n++) {
    let mejor = null;
    const rec = (i, falta, acc) => {
      if (falta === 1) {
        const ls = [...acc, p.slice(i).join(" ")], a = Math.max(...ls.map(l => medir(c, l, 900, NEGRA, -.03)));
        if (!mejor || a < mejor.a) mejor = { a, ls };
        return;
      }
      for (let j = i + 1; j <= p.length - falta + 1; j++) rec(j, falta - 1, [...acc, p.slice(i, j).join(" ")]);
    };
    rec(0, n, []);
    if (mejor.a <= maximo || n === Math.min(p.length, 4)) return mejor.ls;
  }
  return [];
}

/** Caja de la persona: a = alfa 0..1 (w*h) */
export function medirPersona(a, w, h) {
  let tope = -1, izq = w, der = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x] > .5) { if (tope < 0) tope = y; if (x < izq) izq = x; if (x > der) der = x; }
  if (tope < 0) return null;
  const ancho = der - izq + 1, fin = Math.min(h, tope + Math.max(2, Math.floor(ancho * .25)));
  let s = 0, n = 0;
  for (let x = 0; x < w; x++) for (let y = tope; y < fin; y++) if (a[y * w + x] > .5) { s += x; n++; break; }
  return { tope, ancho, cabeza: s / n };
}

function encuadre(w, h, p, zoom, dx, dy) {
  const s = Math.max(1050 / p.ancho, W / w, (H - TOPE) / (h - p.tope)) * zoom;
  return { s, x: Math.min(0, Math.max(W - w * s, W / 2 - p.cabeza * s)) + dx, y: TOPE - p.tope * s + dy };
}

/** o: {foto, recorte, persona, titulo, sub, comillas, aire, zoom, dx, dy, logo} */
export function componer(destino, o) {
  const c = destino.getContext("2d");
  c.imageSmoothingQuality = "high";
  c.fillStyle = "#e9c6cf"; c.fillRect(0, 0, W, H);
  let e;
  if (o.foto) {
    const { width: w, height: h } = o.foto;
    e = o.persona ? encuadre(w, h, o.persona, o.zoom, o.dx, o.dy) : (s => ({ s, x: (W - w * s) / 2, y: (H - h * s) / 2 }))(Math.max(W / w, H / h));
    if (e.y > 0) c.drawImage(o.foto, 0, 0, w, Math.max(2, h / 60), e.x, 0, w * e.s, e.y + 2);
    c.drawImage(o.foto, e.x, e.y, w * e.s, h * e.s);
  }
  c.drawImage(capaDegradado(), 0, 0);
  if (e && o.recorte) c.drawImage(o.recorte, e.x, e.y, o.foto.width * e.s, o.foto.height * e.s);

  c.fillStyle = "#fff"; c.textBaseline = "alphabetic"; c.textAlign = "left"; c.fontKerning = "normal";
  const com = o.comillas, maximo = ANCHO_MAX - (com ? 130 : 0), sub = (o.sub || "").trim().toUpperCase();
  const ls = repartir(c, (o.titulo || "").trim().toUpperCase(), maximo);
  if (ls.length) {
    const k = Math.min(1, maximo / Math.max(...ls.map(l => medir(c, l, 900, NEGRA, -.03))), 3 / ls.length), salto = (SALTO + o.aire) * k, n = ls.length - 1;
    const base = Math.min(472 - salto * n / 2 - (sub ? 39 : 0), 570 - salto * n - (sub ? SALTO_FINA : 0));
    const cajas = ls.map((l, i) => linea(c, l, 900, NEGRA * k, -.03, base + i * salto)), ult = base + n * salto;
    if (sub) linea(c, sub, 300, FINA * Math.min(1, ANCHO_MAX / medir(c, sub, 300, FINA, 0)), 0, ult + SALTO_FINA);
    if (com) {
      comilla(c, "abre", COMILLA * k, cajas[0][0] - 44 * k, base);
      comilla(c, "cierra", COMILLA * k, cajas[n][1] + (/[AL]$/.test(ls[n]) ? 20 : 38) * k, ult - 8 * k);
    }
  }
  if (o.logo) c.drawImage(o.logo, 401, 90);
}
