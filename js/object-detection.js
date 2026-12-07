// Detector COCO-SSD opcional. El runtime y el modelo se ejecutan en el navegador.
// Las imágenes y los fotogramas de vídeo se analizan en canvas local y no se suben.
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

async function detectOnDrawable(source, {
  maxDimension = 640,
  maxItems = 12,
  scoreThreshold = 0.35
} = {}, onStatus = () => {}) {
  const sourceWidth = source.videoWidth || source.naturalWidth || source.width;
  const sourceHeight = source.videoHeight || source.naturalHeight || source.height;
  if (!sourceWidth || !sourceHeight) throw new Error("La imagen o el vídeo todavía no está listo.");

  const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const context = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  if (!context) throw new Error("No se pudo preparar el fotograma para analizarlo.");
  context.drawImage(source, 0, 0, canvas.width, canvas.height);

  const model = await getModel(onStatus);
  const predictions = await model.detect(canvas, maxItems, scoreThreshold);
  return {
    width: canvas.width,
    height: canvas.height,
    sourceWidth,
    sourceHeight,
    items: predictions.map(item => {
      const [x, y, width, height] = item.bbox;
      return {
        class: item.class,
        score: item.score,
        bbox: [Math.round(x), Math.round(y), Math.round(width), Math.round(height)],
        normalized: [x / canvas.width, y / canvas.height, width / canvas.width, height / canvas.height]
      };
    })
  };
}

// Detección en tiempo real sobre un <video>. Debe llamarse de forma espaciada,
// no en cada fotograma, para no saturar CPU/GPU ni calentar el teléfono.
export async function detectObjectsFromSource(source, options = {}, onStatus = () => {}) {
  onStatus("Analizando el encuadre localmente…");
  return detectOnDrawable(source, { maxDimension: 420, maxItems: 8, scoreThreshold: 0.32, ...options }, onStatus);
}

export async function detectObjects(blob, onStatus = () => {}) {
  const bitmap = await createImageBitmap(blob);
  try {
    onStatus("Buscando sujetos y objetos…");
    return await detectOnDrawable(bitmap, { maxDimension: 640, maxItems: 12, scoreThreshold: 0.35 }, onStatus);
  } finally {
    bitmap.close?.();
  }
}
