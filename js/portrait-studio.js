// Detección facial y separación de persona/fondo con modelos públicos ejecutados localmente.
// La fotografía se procesa dentro del navegador; solo se descargan los archivos del modelo.
const TFJS_URL = "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
const FACE_MODEL_URL = "https://cdn.jsdelivr.net/npm/@tensorflow-models/face-detection@1.0.3/dist/face-detection.min.js";
const BODY_MODEL_URL = "https://cdn.jsdelivr.net/npm/@tensorflow-models/body-segmentation@1.0.2/dist/body-segmentation.min.js";

const scriptPromises = new Map();
let modelsPromise = null;

function loadScript(src) {
  if (scriptPromises.has(src)) return scriptPromises.get(src);
  const promise = new Promise((resolve, reject) => {
    const existing = [...document.scripts].find(script => script.src === src);
    if (existing) {
      if (existing.dataset.loaded === "true") resolve();
      else {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", () => reject(new Error("No se pudo cargar un módulo de retrato local.")), { once: true });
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
      reject(new Error("No se pudo descargar el motor de retrato. Comprobá la conexión e intentá nuevamente."));
    };
    document.head.append(script);
  });
  scriptPromises.set(src, promise);
  return promise;
}

async function getModels(onStatus = () => {}) {
  if (!modelsPromise) {
    modelsPromise = (async () => {
      onStatus("Preparando los modelos de retrato…");
      if (!window.tf) await loadScript(TFJS_URL);
      await Promise.all([loadScript(FACE_MODEL_URL), loadScript(BODY_MODEL_URL)]);
      if (!window.tf || !window.faceDetection || !window.bodySegmentation) {
        throw new Error("Los modelos de retrato no están disponibles en este navegador.");
      }
      let backendReady = false;
      try {
        if (window.tf.getBackend() === "webgl") backendReady = true;
        else backendReady = await window.tf.setBackend("webgl");
      } catch {}
      if (!backendReady) {
        try { await window.tf.setBackend("cpu"); } catch {}
      }
      await window.tf.ready();
      onStatus("Cargando detector facial y segmentación de persona…");
      const [faceDetector, segmenter] = await Promise.all([
        window.faceDetection.createDetector(
          window.faceDetection.SupportedModels.MediaPipeFaceDetector,
          { runtime: "tfjs", modelType: "short", maxFaces: 6 }
        ),
        window.bodySegmentation.createSegmenter(
          window.bodySegmentation.SupportedModels.MediaPipeSelfieSegmentation,
          { runtime: "tfjs", modelType: "general" }
        )
      ]);
      return { faceDetector, segmenter };
    })().catch(error => {
      modelsPromise = null;
      throw error;
    });
  }
  return modelsPromise;
}

function normalizeFace(face, width, height) {
  const box = face.box || {};
  let x = Number(box.xMin ?? face.topLeft?.[0] ?? face.topLeft?.x ?? 0);
  let y = Number(box.yMin ?? face.topLeft?.[1] ?? face.topLeft?.y ?? 0);
  let w = Number(box.width ?? ((face.bottomRight?.[0] ?? 0) - x));
  let h = Number(box.height ?? ((face.bottomRight?.[1] ?? 0) - y));
  if (!(w > 0 && h > 0)) return null;
  x = Math.max(0, Math.min(width, x));
  y = Math.max(0, Math.min(height, y));
  w = Math.max(0, Math.min(width - x, w));
  h = Math.max(0, Math.min(height - y, h));
  return { x, y, width: w, height: h, area: w * h, center: { x: (x + w / 2) / width, y: (y + h / 2) / height } };
}

export async function analyzePortrait(blob, onStatus = () => {}) {
  if (!blob || !blob.type?.startsWith("image/")) throw new Error("No hay una fotografía válida para analizar.");
  const bitmap = await createImageBitmap(blob);
  try {
    const { faceDetector, segmenter } = await getModels(onStatus);
    onStatus("Reconociendo rostros…");
    let rawFaces = [];
    let faceError = null;
    try {
      rawFaces = await faceDetector.estimateFaces(bitmap, { flipHorizontal: false });
    } catch (error) {
      faceError = error;
      console.warn("La detección facial no pudo completarse.", error);
    }
    const faces = rawFaces.map(face => normalizeFace(face, bitmap.width, bitmap.height)).filter(Boolean);
    onStatus("Separando persona y fondo…");
    const segmentations = await segmenter.segmentPeople(bitmap, {
      multiSegmentation: false,
      segmentBodyParts: false,
      flipHorizontal: false
    });
    if (!segmentations?.length) throw new Error("No se detectó una persona suficientemente clara para separar el fondo.");
    return {
      bitmap,
      width: bitmap.width,
      height: bitmap.height,
      faces,
      faceError,
      segmentations
    };
  } catch (error) {
    bitmap.close?.();
    throw error;
  }
}

export async function renderPortraitBokeh(analysis, blurAmount = 10, maxDimension = 6000) {
  if (!analysis?.bitmap || !analysis.segmentations?.length) {
    throw new Error("Primero analizá una fotografía para separar el fondo.");
  }
  const amount = Math.max(1, Math.min(20, Math.round(Number(blurAmount) || 1)));
  const scale = Math.min(1, maxDimension / Math.max(analysis.width, analysis.height));
  const width = Math.max(1, Math.round(analysis.width * scale));
  const height = Math.max(1, Math.round(analysis.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  await window.bodySegmentation.drawBokehEffect(
    canvas,
    analysis.bitmap,
    analysis.segmentations,
    0.5,
    amount,
    Math.max(1, Math.round(amount * 0.25)),
    false
  );
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob
      ? resolve({ blob, width, height, blurAmount: amount })
      : reject(new Error("No se pudo exportar el desenfoque de retrato.")), "image/jpeg", 0.95);
  });
}

export function getLargestFaceFocus(analysis) {
  if (!analysis?.faces?.length) return null;
  return [...analysis.faces].sort((a, b) => b.area - a.area)[0].center;
}

export function releasePortraitAnalysis(analysis) {
  analysis?.bitmap?.close?.();
}
