// Fusión fotográfica local: HDR por exposición múltiple y reducción de ruido por ráfaga.
// No sustituye un sensor HDR dedicado ni corrige perfectamente objetos en movimiento.

function sleepFrame() {
  return new Promise(resolve => requestAnimationFrame(() => resolve()));
}

function getLuminance(data, index) {
  return 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
}

function makeLumaSample(data, width, height, sampleWidth = 72, sampleHeight = 54) {
  const values = new Float32Array(sampleWidth * sampleHeight);
  let sum = 0;
  for (let y = 0; y < sampleHeight; y++) {
    const sourceY = Math.min(height - 1, Math.floor((y + 0.5) * height / sampleHeight));
    for (let x = 0; x < sampleWidth; x++) {
      const sourceX = Math.min(width - 1, Math.floor((x + 0.5) * width / sampleWidth));
      const value = getLuminance(data, (sourceY * width + sourceX) * 4) / 255;
      const index = y * sampleWidth + x;
      values[index] = value;
      sum += value;
    }
  }
  const mean = sum / values.length;
  let variance = 0;
  for (let i = 0; i < values.length; i++) variance += (values[i] - mean) ** 2;
  const deviation = Math.sqrt(variance / values.length) || 1;
  for (let i = 0; i < values.length; i++) values[i] = (values[i] - mean) / deviation;
  return { values, width: sampleWidth, height: sampleHeight };
}

export function estimateTranslation(reference, candidate, maxShift = 4) {
  const width = reference.width;
  const height = reference.height;
  if (candidate.width !== width || candidate.height !== height) return { x: 0, y: 0, score: Infinity };
  let best = { x: 0, y: 0, score: Infinity };
  for (let dy = -maxShift; dy <= maxShift; dy++) {
    for (let dx = -maxShift; dx <= maxShift; dx++) {
      let error = 0;
      let count = 0;
      for (let y = maxShift + 2; y < height - maxShift - 2; y += 2) {
        const candidateY = y + dy;
        for (let x = maxShift + 2; x < width - maxShift - 2; x += 2) {
          const candidateX = x + dx;
          const a = reference.values[y * width + x];
          const b = candidate.values[candidateY * width + candidateX];
          error += Math.abs(a - b);
          count++;
        }
      }
      const score = count ? error / count : Infinity;
      if (score < best.score) best = { x: dx, y: dy, score };
    }
  }
  // Una coincidencia baja suele indicar que la escena cambió o que la cámara se movió demasiado.
  return best.score > 0.72 ? { x: 0, y: 0, score: best.score } : best;
}

export function fusePixelArrays(frames, width, height, mode = "hdr", offsets = []) {
  if (!Array.isArray(frames) || frames.length < 2) throw new Error("Se necesitan al menos dos fotogramas para la fusión.");
  const length = width * height * 4;
  if (frames.some(frame => frame.length !== length)) throw new Error("Los fotogramas no tienen las mismas dimensiones.");
  const output = new Uint8ClampedArray(length);
  const reference = frames[0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = (y * width + x) * 4;
      let r = 0, g = 0, b = 0, totalWeight = 0;
      if (mode === "night") {
        const refLuma = getLuminance(reference, pixel);
        let count = 0;
        for (let frameIndex = 0; frameIndex < frames.length; frameIndex++) {
          const offset = offsets[frameIndex] || { x: 0, y: 0 };
          const sx = Math.round(x + offset.x);
          const sy = Math.round(y + offset.y);
          if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
          const sourceIndex = (sy * width + sx) * 4;
          const data = frames[frameIndex];
          const luma = getLuminance(data, sourceIndex);
          // Los píxeles con movimiento local se toman de la primera foto para reducir dobles contornos.
          if (frameIndex > 0 && Math.abs(luma - refLuma) > 30) continue;
          r += data[sourceIndex]; g += data[sourceIndex + 1]; b += data[sourceIndex + 2];
          count++;
        }
        if (!count) {
          r = reference[pixel]; g = reference[pixel + 1]; b = reference[pixel + 2]; count = 1;
        }
        r /= count; g /= count; b /= count;
      } else {
        for (let frameIndex = 0; frameIndex < frames.length; frameIndex++) {
          const offset = offsets[frameIndex] || { x: 0, y: 0 };
          const sx = Math.round(x + offset.x);
          const sy = Math.round(y + offset.y);
          if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
          const sourceIndex = (sy * width + sx) * 4;
          const data = frames[frameIndex];
          const red = data[sourceIndex], green = data[sourceIndex + 1], blue = data[sourceIndex + 2];
          const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
          const saturation = (Math.max(red, green, blue) - Math.min(red, green, blue)) / 255;
          const distance = (luminance - 0.5) / 0.22;
          const wellExposed = Math.exp(-0.5 * distance * distance);
          const weight = Math.max(0.0001, wellExposed * (0.72 + saturation * 0.28));
          r += red * weight; g += green * weight; b += blue * weight;
          totalWeight += weight;
        }
        if (!totalWeight) {
          r = reference[pixel]; g = reference[pixel + 1]; b = reference[pixel + 2];
        } else {
          r /= totalWeight; g /= totalWeight; b /= totalWeight;
        }
      }
      output[pixel] = r;
      output[pixel + 1] = g;
      output[pixel + 2] = b;
      output[pixel + 3] = 255;
    }
  }
  return output;
}

async function loadFrame(blob, width, height) {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("No se pudo preparar la fusión fotográfica.");
    context.drawImage(bitmap, 0, 0, width, height);
    return context.getImageData(0, 0, width, height).data;
  } finally {
    bitmap.close?.();
  }
}

export async function mergeComputationalFrames(blobs, {
  mode = "hdr",
  maxDimension = 2200,
  jpegQuality = 0.93,
  onProgress = () => {}
} = {}) {
  if (!Array.isArray(blobs) || blobs.length < 2) throw new Error("No hay suficientes fotografías para combinar.");
  if (!['hdr', 'night'].includes(mode)) throw new Error("Modo de fusión desconocido.");
  let firstBitmap;
  try {
    firstBitmap = await createImageBitmap(blobs[0]);
    const sourceWidth = firstBitmap.width;
    const sourceHeight = firstBitmap.height;
    const scale = Math.min(1, Math.max(320, maxDimension) / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    firstBitmap.close?.();
    firstBitmap = null;

    const frameData = [];
    const smallSamples = [];
    for (let index = 0; index < blobs.length; index++) {
      onProgress(`Procesando ${mode === "hdr" ? "HDR" : "Noche"} · fotograma ${index + 1}/${blobs.length}`);
      await sleepFrame();
      const data = await loadFrame(blobs[index], width, height);
      frameData.push(data);
      smallSamples.push(makeLumaSample(data, width, height));
    }

    const referenceSample = smallSamples[0];
    const offsets = smallSamples.map((sample, index) => {
      if (index === 0) return { x: 0, y: 0, score: 0 };
      const shift = estimateTranslation(referenceSample, sample, 4);
      return {
        x: shift.x * width / sample.width,
        y: shift.y * height / sample.height,
        score: shift.score
      };
    });

    onProgress("Fusionando detalle y tonos…");
    await sleepFrame();
    const alignedOffsets = offsets.map(offset => ({ x: offset.x, y: offset.y }));
    const fused = fusePixelArrays(frameData, width, height, mode, alignedOffsets);
    // Liberar referencias a los fotogramas antes de codificar el archivo final.
    frameData.length = 0;
    smallSamples.length = 0;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("No se pudo generar la imagen combinada.");
    context.putImageData(new ImageData(fused, width, height), 0, 0);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(result => result
        ? resolve(result)
        : reject(new Error("No se pudo exportar la imagen combinada.")), "image/jpeg", Math.max(0.65, Math.min(0.99, jpegQuality)));
    });
    return {
      blob, width, height,
      megapixels: Number((width * height / 1_000_000).toFixed(1)),
      frames: blobs.length,
      mode,
      maxDimension: Math.max(width, height),
      alignmentOffsets: offsets,
      bytes: blob.size
    };
  } finally {
    firstBitmap?.close?.();
  }
}
