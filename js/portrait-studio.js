// Detección facial en vivo y separación de persona/fondo con modelos públicos.
// Los modelos se descargan por primera vez; las imágenes se procesan en el navegador.
const TFJS_URL = "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
const FACE_MODEL_URL = "https://cdn.jsdelivr.net/npm/@tensorflow-models/face-detection@1.0.3/dist/face-detection.min.js";
const BODY_MODEL_URL = "https://cdn.jsdelivr.net/npm/@tensorflow-models/body-segmentation@1.0.2/dist/body-segmentation.min.js";

const scriptPromises = new Map();
let runtimePromise = null;
let faceDetectorPromise = null;
let segmenterPromise = null;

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

async function ensureTensorFlow(onStatus = () => {}) {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      onStatus("Preparando TensorFlow.js…");
      if (!window.tf) await loadScript(TFJS_URL);
      if (!window.tf) throw new Error("TensorFlow.js no está disponible en este navegador.");
      let backendReady = false;
      try {
        if (window.tf.getBackend() === "webgl") backendReady = true;
        else backendReady = await window.tf.setBackend("webgl");
      } catch {}
      if (!backendReady) {
        try { await window.tf.setBackend("cpu"); } catch {}
      }
      await window.tf.ready();
    })().catch(error => {
      runtimePromise = null;
      throw error;
    });
  }
  return runtimePromise;
}

async function getFaceDetector(onStatus = () => {}) {
  if (!faceDetectorPromise) {
    faceDetectorPromise = (async () => {
      await ensureTensorFlow(onStatus);
      onStatus("Cargando detector facial local…");
      await loadScript(FACE_MODEL_URL);
      if (!window.faceDetection) throw new Error("El detector facial no está disponible.");
      return window.faceDetection.createDetector(
        window.faceDetection.SupportedModels.MediaPipeFaceDetector,
        { runtime: "tfjs", modelType: "short", maxFaces: 6 }
      );
    })().catch(error => {
      faceDetectorPromise = null;
      throw error;
    });
  }
  return faceDetectorPromise;
}

async function getSegmenter(onStatus = () => {}) {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      await ensureTensorFlow(onStatus);
      onStatus("Cargando segmentación de persona…");
      await loadScript(BODY_MODEL_URL);
      if (!window.bodySegmentation) throw new Error("La segmentación de persona no está disponible.");
      return window.bodySegmentation.createSegmenter(
        window.bodySegmentation.SupportedModels.MediaPipeSelfieSegmentation,
        { runtime: "tfjs", modelType: "general" }
      );
    })().catch(error => {
      segmenterPromise = null;
      throw error;
    });
  }
  return segmenterPromise;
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
  const scoreValue = face.score ?? face.probability ?? face.box?.score ?? 0;
  const score = Array.isArray(scoreValue) ? Number(scoreValue[0]) || 0 : Number(scoreValue) || 0;
  return {
    x, y, width: w, height: h, area: w * h, score,
    center: { x: (x + w / 2) / width, y: (y + h / 2) / height },
    normalized: [x / width, y / height, w / width, h / height]
  };
}

export async function detectFacesFromSource(source, onStatus = () => {}) {
  const width = source?.videoWidth || source?.naturalWidth || source?.width;
  const height = source?.videoHeight || source?.naturalHeight || source?.height;
  if (!source || !width || !height) throw new Error("La vista previa todavía no está lista para detectar rostros.");
  const detector = await getFaceDetector(onStatus);
  const rawFaces = await detector.estimateFaces(source, { flipHorizontal: false });
  return {
    width, height,
    faces: rawFaces.map(face => normalizeFace(face, width, height)).filter(Boolean)
  };
}

export async function analyzePortrait(blob, onStatus = () => {}) {
  if (!blob || !blob.type?.startsWith("image/")) throw new Error("No hay una fotografía válida para analizar.");
  const bitmap = await createImageBitmap(blob);
  try {
    const [faceDetector, segmenter] = await Promise.all([getFaceDetector(onStatus), getSegmenter(onStatus)]);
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
    return { bitmap, width: bitmap.width, height: bitmap.height, faces, faceError, segmentations };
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
    canvas, analysis.bitmap, analysis.segmentations, 0.5, amount,
    Math.max(1, Math.round(amount * 0.25)), false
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
