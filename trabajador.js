import * as ort from "./lib/ort.wasm.min.mjs";
let s;
onmessage = async ({ data: { id, modelo, x, dims } }) => {
  try {
    if (modelo) {
      ort.env.wasm.wasmPaths = new URL("./lib/", import.meta.url).href;
      ort.env.wasm.numThreads = 1;   // con varios hilos se cuelga al arrancar
      s = await ort.InferenceSession.create(modelo, { executionProviders: ["wasm"] });
      postMessage({ id });
    } else {
      const r = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", x, dims) });
      postMessage({ id, a: r[s.outputNames[0]].data });
    }
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
