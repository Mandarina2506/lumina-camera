// Detector COCO-SSD opcional. El modelo y la inferencia se ejecutan en el navegador;
// la imagen se transforma en un canvas local y nunca se envía a un servidor.
const TFJS_URL = "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
const COCO_SSD_URL = "https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js";
let modelPromise = null;
const scriptPromises = new Map();

function loadScript(src) {
  if (scriptPromises.has(src)) return scriptPromises.get(src);
  const promise = new Promise((resolve, reject) => {
    const existing = [...document.scripts].find(script => script.src === src);
    if (existing) {
      if (existing.dataset.loaded === "true") resolve();
      else {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", () => reject(new Error("No se pudo cargar el detector local.")), { once: true });
      }
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.crossOrigin = "anonymous";
    script.onload = () => { script.dataset.loaded = "true"; resolve(); };
    script.onerror = () => {
      scriptPromises.delete(src);
      reject(new Error("No se pudo descargar el motor de detección."));
    };
    document.head.append(script);
  });
  scriptPromises.set(src, promise);
  return promise;
}

async function getModel(onStatus) {
  if (!modelPromise) {
    modelPromise = (async () => {
      onStatus?.("Preparando el detector local…");
      if (!window.tf) await loadScript(TFJS_URL);
      await loadScript(COCO_SSD_URL);
      if (!window.tf || !window.cocoSsd) throw new Error("COCO-SSD no está disponible en este navegador.");
      let backendReady = false;
      try { backendReady = await window.tf.setBackend("webgl"); } catch {}
      if (!backendReady) {
        try { await window.tf.setBackend("cpu"); } catch {}
      }
      await window.tf.ready();
      onStatus?.("Descargando el modelo de detección (solo la primera vez)…");
      return window.cocoSsd.load({ base: "lite_mobilenet_v2" });
    })().catch(error => { modelPromise = null; throw error; });
  }
  return modelPromise;
}

export async function detectObjects(blob, onStatus = () => {}) {
  const model = await getModel(onStatus);
  onStatus("Buscando sujetos y objetos…");
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const predictions = await model.detect(canvas, 12, 0.35);
  return {
    width: canvas.width,
    height: canvas.height,
    items: predictions.map(item => ({
      class: item.class,
      score: item.score,
      bbox: item.bbox.map(value => Math.round(value))
    }))
  };
}
