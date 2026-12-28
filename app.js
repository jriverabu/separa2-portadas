import { componer, medirPersona, lienzo, W } from "./componer.js?v=2";
import { mascara, soloLaMayor, recortar, cargarModelo } from "./recorte.js?v=2";
const $ = id => document.getElementById(id), cv = $("lienzo");
const o = { foto: null, recorte: null, persona: null, logo: null, zoom: 1, dx: 0, dy: 0 };
let turno = 0, ocupado = false, pedido = 0;

function leer() {
  Object.assign(o, { titulo: $("titulo").value || (o.foto ? "" : $("titulo").placeholder), sub: $("sub").value, comillas: $("comillas").checked, aire: $("aire").checked ? 22 : 0, zoom: +$("zoom").value });
}
function pintar() {
  cancelAnimationFrame(pedido);
  pedido = requestAnimationFrame(() => {
    leer(); componer(cv, o);
    $("descargar").disabled = ocupado || !o.recorte || !$("titulo").value.trim();
    cv.classList.toggle("movible", !!o.recorte);
  });
}
const decir = t => { $("estado").textContent = t; };
const respirar = () => new Promise(r => setTimeout(r, 30));
function centrar() { o.dx = o.dy = 0; $("zoom").value = 1; pintar(); }

export async function abrir(archivo, calcular = mascara) {
  const mio = ++turno;
  let bmp;
  try { bmp = await createImageBitmap(archivo, { imageOrientation: "from-image" }); }
  catch { decir("No pude abrir ese archivo. Prueba con una foto JPG o PNG."); return; }
  if (mio !== turno) return;
  // 2400 px de alto sobran para una portada de 1920 y evitan agotar la memoria del celular
  const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), foto = lienzo(Math.round(bmp.width * k), Math.round(bmp.height * k)), c = foto.getContext("2d");
  c.imageSmoothingQuality = "high"; c.fillStyle = "#fff"; c.fillRect(0, 0, foto.width, foto.height); c.drawImage(bmp, 0, 0, foto.width, foto.height); bmp.close();
  Object.assign(o, { foto, recorte: null, persona: null }); ocupado = true;
  $("nombre").textContent = archivo.name || "Foto cargada";
  centrar(); decir("Recortando a la persona… la primera vez tarda un poco más.");
  try {
    let a = await calcular(foto);
    if (mio !== turno) return;
    a = soloLaMayor(a, foto.width, foto.height);
    const p = a && medirPersona(a, foto.width, foto.height);
    if (!p) { decir("No encontré a ninguna persona en la foto. Prueba con otra."); return; }
    decir("Limpiando los bordes…"); await respirar();
    if (mio !== turno) return;
    const recorte = recortar(foto, a);
    Object.assign(o, { recorte, persona: p }); decir("");
  } catch (e) {
    console.error(e); if (mio === turno) decir("No se pudo recortar la foto. Recarga la página e inténtalo de nuevo.");
  } finally { if (mio === turno) { ocupado = false; pintar(); } }
}

$("foto").addEventListener("change", e => { const f = e.target.files[0]; if (f) abrir(f); e.target.value = ""; });
addEventListener("dragover", e => { e.preventDefault(); document.body.classList.add("arrastrando"); });
addEventListener("dragleave", e => { if (!e.relatedTarget) document.body.classList.remove("arrastrando"); });
addEventListener("drop", e => { e.preventDefault(); document.body.classList.remove("arrastrando"); const f = e.dataTransfer.files[0]; if (f) abrir(f); });
$("form").addEventListener("input", pintar);
$("reiniciar").addEventListener("click", centrar);

let desde;
cv.addEventListener("pointerdown", e => { if (!o.recorte) return; desde = { x: e.clientX, y: e.clientY, dx: o.dx, dy: o.dy }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener("pointermove", e => { if (!desde) return; const k = W / cv.clientWidth; o.dx = desde.dx + (e.clientX - desde.x) * k; o.dy = desde.dy + (e.clientY - desde.y) * k; pintar(); });
for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, () => { desde = null; });

$("form").addEventListener("submit", e => {
  e.preventDefault(); if ($("descargar").disabled) return;
  leer(); componer(cv, o);
  cv.toBlob(b => {
    const a = document.createElement("a"), nom = o.titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    a.href = URL.createObjectURL(b); a.download = `separa2-${nom || "portada"}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, "image/png");
});

const logo = new Image(); logo.src = "logo.png";
await Promise.all([logo.decode(), ...[300, 900].map(p => document.fonts.load(`${p} 100px Poppins`, "AÓ¿"))]);
o.logo = logo; pintar();
cargarModelo().catch(() => {});   // se va cargando mientras escriben
