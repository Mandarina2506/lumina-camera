export const PHOTO_QUALITY_PRESETS = {
  economy: { label: "Ahorro", width: 1280, height: 720, jpegQuality: 0.76, useStillPhoto: false, maxDimension: 1600 },
  standard: { label: "Estándar", width: 1920, height: 1080, jpegQuality: 0.86, useStillPhoto: false, maxDimension: 2560 },
  high: { label: "Alta", width: 2560, height: 1440, jpegQuality: 0.93, useStillPhoto: true, maxDimension: 4000 },
  maximum: { label: "Máxima", width: 3840, height: 2160, jpegQuality: 0.98, useStillPhoto: true, maxDimension: 6000 }
};

export function getCenteredCrop(sourceWidth, sourceHeight, aspect = "original", focalPoint = null, zoom = 1) {
  if (!sourceWidth || !sourceHeight) throw new Error("La cámara todavía no está lista.");
  const ratios = { "4:3": 4 / 3, "16:9": 16 / 9, "1:1": 1, "3:2": 3 / 2, "9:16": 9 / 16 };
  const targetRatio = aspect === "original" ? sourceWidth / sourceHeight : ratios[aspect];
  if (!targetRatio) throw new Error("Relación de aspecto no válida.");

  const sourceRatio = sourceWidth / sourceHeight;
  let sw = sourceWidth, sh = sourceHeight;
  if (sourceRatio > targetRatio) sw = sourceHeight * targetRatio;
  else if (sourceRatio < targetRatio) sh = sourceWidth / targetRatio;

  const safeZoom = Math.max(1, Math.min(3, Number(zoom) || 1));
  sw /= safeZoom;
  sh /= safeZoom;
  const centerX = Number.isFinite(focalPoint?.x) ? Math.max(0, Math.min(1, focalPoint.x)) * sourceWidth : sourceWidth / 2;
  const centerY = Number.isFinite(focalPoint?.y) ? Math.max(0, Math.min(1, focalPoint.y)) * sourceHeight : sourceHeight / 2;
  const sx = Math.max(0, Math.min(sourceWidth - sw, centerX - sw / 2));
  const sy = Math.max(0, Math.min(sourceHeight - sh, centerY - sh / 2));
  return {
    sx: Math.round(sx), sy: Math.round(sy),
    sw: Math.max(1, Math.round(sw)), sh: Math.max(1, Math.round(sh)),
    width: Math.max(1, Math.round(sw)), height: Math.max(1, Math.round(sh)),
    aspect: targetRatio
  };
}

export class CameraController {
  constructor(video, canvas) {
    this.video = video;
    this.canvas = canvas;
    this.stream = null;
    this.imageCapture = null;
    this.photoCapabilities = null;
    this.qualityKey = "high";
    this.lastCaptureInfo = null;
    this.softwareZoom = 1;
    this.hardwareZoom = false;
  }

  async start(qualityKey = this.qualityKey) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Este navegador no permite acceder a la cámara. Abrí LUMINA mediante HTTPS o localhost.");
    }
    this.stop();
    this.qualityKey = PHOTO_QUALITY_PRESETS[qualityKey] ? qualityKey : "high";
    const profile = PHOTO_QUALITY_PRESETS[this.qualityKey];
    // Si hay captura fija disponible, mantenemos la vista previa en 1080p
    // y solicitamos la resolución alta directamente al sensor al disparar.
    const previewProfile = profile.useStillPhoto && typeof window.ImageCapture === "function"
      ? PHOTO_QUALITY_PRESETS.standard
      : profile;
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: previewProfile.width },
        height: { ideal: previewProfile.height }
      },
      audio: false
    });
    this.video.srcObject = this.stream;
    await this.video.play();
    await this.prepareImageCapture();
    this.configureZoomMode();
    return this.getCaptureInfo();
  }

  async prepareImageCapture() {
    this.imageCapture = null;
    this.photoCapabilities = null;
    const track = this.getTrack();
    if (!track || typeof window.ImageCapture !== "function") return;
    try {
      this.imageCapture = new window.ImageCapture(track);
      if (typeof this.imageCapture.getPhotoCapabilities === "function") {
        this.photoCapabilities = await this.imageCapture.getPhotoCapabilities();
      }
    } catch (error) {
      this.imageCapture = null;
      this.photoCapabilities = null;
      console.info("ImageCapture no está disponible; se usará el fotograma de vídeo.", error);
    }
  }

  async setQualityProfile(qualityKey) {
    if (!PHOTO_QUALITY_PRESETS[qualityKey]) throw new Error("Calidad de fotografía no válida.");
    this.qualityKey = qualityKey;
    const track = this.getTrack();
    const profile = PHOTO_QUALITY_PRESETS[qualityKey];
    const previewProfile = profile.useStillPhoto && typeof this.imageCapture?.takePhoto === "function"
      ? PHOTO_QUALITY_PRESETS.standard
      : profile;
    if (track?.applyConstraints) {
      try {
        await track.applyConstraints({ width: { ideal: previewProfile.width }, height: { ideal: previewProfile.height } });
      } catch (error) {
        // La cámara puede mantener una resolución inferior; se conserva el perfil JPEG elegido.
        console.info("La cámara no aceptó el cambio de resolución solicitado.", error);
      }
      await this.prepareImageCapture();
      this.configureZoomMode();
    }
    return this.getCaptureInfo();
  }

  getTrack() {
    return this.stream?.getVideoTracks?.()[0] || null;
  }

  getCapabilities() {
    const track = this.getTrack();
    try { return track?.getCapabilities?.() || {}; } catch { return {}; }
  }

  getSettings() {
    const track = this.getTrack();
    try { return track?.getSettings?.() || {}; } catch { return {}; }
  }

  configureZoomMode() {
    const capabilities = this.getCapabilities();
    this.hardwareZoom = Boolean(capabilities.zoom && Number.isFinite(capabilities.zoom.min) && Number.isFinite(capabilities.zoom.max));
    if (this.hardwareZoom) {
      const settings = this.getSettings();
      this.softwareZoom = 1;
      this.video.style.transform = "";
      return { mode: "hardware", min: capabilities.zoom.min, max: capabilities.zoom.max, value: settings.zoom || capabilities.zoom.min };
    }
    this.softwareZoom = Math.max(1, Math.min(3, this.softwareZoom || 1));
    this.video.style.transform = `scale(${this.softwareZoom})`;
    this.video.style.transformOrigin = "center center";
    return { mode: "digital", min: 1, max: 3, value: this.softwareZoom };
  }

  async setSoftwareZoom(value) {
    if (this.hardwareZoom) throw new Error("El zoom del dispositivo está disponible; utilizá su control nativo.");
    this.softwareZoom = Math.max(1, Math.min(3, Number(value) || 1));
    this.video.style.transform = `scale(${this.softwareZoom})`;
    this.video.style.transformOrigin = "center center";
    return this.softwareZoom;
  }

  getZoomState() {
    if (this.hardwareZoom) {
      const settings = this.getSettings();
      const capabilities = this.getCapabilities();
      return { mode: "hardware", value: settings.zoom || capabilities.zoom?.min || 1 };
    }
    return { mode: "digital", value: this.softwareZoom || 1 };
  }

  getExposureCompensationRange() {
    const range = this.getCapabilities().exposureCompensation;
    if (!range || !Number.isFinite(range.min) || !Number.isFinite(range.max)) return null;
    return range;
  }

  async setExposureCompensation(value) {
    const range = this.getExposureCompensationRange();
    if (!range) throw new Error("Esta cámara no expone control de compensación de exposición.");
    const bounded = Math.max(range.min, Math.min(range.max, Number(value)));
    await this.setControl("exposureCompensation", bounded);
    await new Promise(resolve => setTimeout(resolve, 180));
    return this.getSettings().exposureCompensation ?? bounded;
  }

  getStillPhotoSettings(profile = PHOTO_QUALITY_PRESETS[this.qualityKey]) {
    const widthRange = this.photoCapabilities?.imageWidth;
    const heightRange = this.photoCapabilities?.imageHeight;
    if (!widthRange || !heightRange || !Number.isFinite(widthRange.max) || !Number.isFinite(heightRange.max)) return null;

    const scale = Math.min(1, profile.maxDimension / Math.max(widthRange.max, heightRange.max));
    const snapToRange = (value, range) => {
      const min = Number.isFinite(range.min) ? range.min : 1;
      const max = range.max;
      const step = Number.isFinite(range.step) && range.step > 0 ? range.step : 1;
      const stepped = min + Math.floor((value - min) / step) * step;
      return Math.round(Math.max(min, Math.min(max, stepped)));
    };

    return {
      imageWidth: snapToRange(widthRange.max * scale, widthRange),
      imageHeight: snapToRange(heightRange.max * scale, heightRange)
    };
  }

  getCaptureInfo() {
    const settings = this.getSettings();
    const profile = PHOTO_QUALITY_PRESETS[this.qualityKey] || PHOTO_QUALITY_PRESETS.high;
    const stillAvailable = Boolean(typeof this.imageCapture?.takePhoto === "function" && profile.useStillPhoto);
    let width = settings.width || this.video.videoWidth || 0;
    let height = settings.height || this.video.videoHeight || 0;
    const stillSettings = stillAvailable ? this.getStillPhotoSettings(profile) : null;
    if (stillSettings) {
      width = stillSettings.imageWidth;
      height = stillSettings.imageHeight;
    }
    return {
      qualityKey: this.qualityKey,
      label: profile.label,
      width,
      height,
      stillAvailable,
      requestedStillSize: stillSettings,
      source: stillAvailable ? "captura fija del sensor" : "fotograma de cámara"
    };
  }

  async setControl(name, value) {
    const track = this.getTrack();
    if (!track?.applyConstraints) throw new Error("Este dispositivo no permite modificar ese ajuste.");
    await track.applyConstraints({ advanced: [{ [name]: value }] });
    return this.getSettings();
  }

  async capture(aspect = "original", focalPoint = null, zoom = 1, qualityKey = this.qualityKey) {
    if (!this.video.videoWidth || !this.video.videoHeight) return null;
    const key = PHOTO_QUALITY_PRESETS[qualityKey] ? qualityKey : this.qualityKey;
    const profile = PHOTO_QUALITY_PRESETS[key];
    let source = this.video;
    let bitmap = null;
    let captureSource = "fotograma de cámara";

    if (profile.useStillPhoto && this.imageCapture) {
      try {
        const photoSettings = this.getStillPhotoSettings(profile);
        let stillBlob;
        try {
          stillBlob = await this.imageCapture.takePhoto(photoSettings || undefined);
        } catch (settingsError) {
          // Algunos navegadores exponen ImageCapture pero no aceptan dimensiones solicitadas.
          stillBlob = await this.imageCapture.takePhoto();
        }
        bitmap = await createImageBitmap(stillBlob);
        source = bitmap;
        captureSource = "captura fija del sensor";
      } catch (error) {
        console.info("La captura fija no pudo completarse; se usará el fotograma de cámara.", error);
      }
    }

    try {
      const sourceWidth = source.videoWidth || source.width;
      const sourceHeight = source.videoHeight || source.height;
      const crop = getCenteredCrop(sourceWidth, sourceHeight, aspect, focalPoint, zoom);
      const scale = Math.min(1, profile.maxDimension / Math.max(crop.width, crop.height));
      const outputWidth = Math.max(1, Math.round(crop.width * scale));
      const outputHeight = Math.max(1, Math.round(crop.height * scale));
      this.canvas.width = outputWidth;
      this.canvas.height = outputHeight;
      const context = this.canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("No se pudo preparar la imagen de captura.");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, outputWidth, outputHeight);
      const blob = await new Promise((resolve, reject) => {
        this.canvas.toBlob(result => result ? resolve(result) : reject(new Error("El navegador no pudo generar la fotografía.")), "image/jpeg", profile.jpegQuality);
      });
      this.lastCaptureInfo = {
        qualityKey: key,
        label: profile.label,
        width: outputWidth,
        height: outputHeight,
        megapixels: Number((outputWidth * outputHeight / 1_000_000).toFixed(1)),
        jpegQuality: profile.jpegQuality,
        source: captureSource,
        bytes: blob.size
      };
      return blob;
    } finally {
      bitmap?.close?.();
    }
  }

  async captureExposureBracket(aspect = "original", focalPoint = null, zoom = 1, qualityKey = this.qualityKey, onProgress = () => {}) {
    const range = this.getExposureCompensationRange();
    if (!range || range.max - range.min < 0.8) {
      throw new Error("HDR real no está disponible: el navegador no expone un rango suficiente de compensación de exposición.");
    }
    const track = this.getTrack();
    const original = this.getSettings().exposureCompensation ?? 0;
    const step = Number.isFinite(range.step) && range.step > 0 ? range.step : 0.1;
    const clamp = value => Math.max(range.min, Math.min(range.max, value));
    const snap = value => Number(clamp(range.min + Math.round((clamp(value) - range.min) / step) * step).toFixed(3));
    let exposures = [...new Set([-1.3, 0, 1.3].map(offset => snap(original + offset)))];
    if (exposures.length < 3) {
      exposures = [...new Set([snap(range.min), snap((range.min + range.max) / 2), snap(range.max)])];
    }
    if (exposures.length < 3) throw new Error("El rango de exposición disponible no permite tres niveles HDR distintos.");
    const frames = [];
    try {
      for (let index = 0; index < exposures.length; index++) {
        onProgress(`HDR · exposición ${index + 1} de ${exposures.length}`);
        await this.setExposureCompensation(exposures[index]);
        const blob = await this.capture(aspect, focalPoint, zoom, qualityKey);
        if (!blob) throw new Error("La cámara no devolvió una imagen para el HDR.");
        frames.push(blob);
      }
      const profile = PHOTO_QUALITY_PRESETS[qualityKey] || PHOTO_QUALITY_PRESETS.high;
      return { frames, exposures, source: this.lastCaptureInfo?.source || (profile.useStillPhoto && this.imageCapture ? "captura fija del sensor" : "fotogramas de cámara") };
    } finally {
      try {
        if (track?.readyState === "live") await this.setExposureCompensation(original);
      } catch (error) {
        console.warn("No se pudo restaurar la exposición original después del HDR.", error);
      }
    }
  }

  async captureNightBurst(aspect = "original", focalPoint = null, zoom = 1, qualityKey = this.qualityKey, onProgress = () => {}) {
    const range = this.getExposureCompensationRange();
    const track = this.getTrack();
    const original = this.getSettings().exposureCompensation ?? 0;
    let exposureUsed = original;
    let exposureAdjusted = false;
    if (range) exposureUsed = Math.max(range.min, Math.min(range.max, original + 0.55));
    const frames = [];
    try {
      if (range && exposureUsed !== original) {
        try {
          await this.setExposureCompensation(exposureUsed);
          exposureAdjusted = true;
        } catch (error) {
          exposureUsed = original;
          console.info("El control de exposición no aceptó el ajuste nocturno; se continúa con la exposición automática.", error);
        }
      }
      for (let index = 0; index < 4; index++) {
        onProgress(`Noche · fotografía ${index + 1} de 4. Mantené el teléfono quieto.`);
        const blob = await this.capture(aspect, focalPoint, zoom, qualityKey);
        if (!blob) throw new Error("La cámara no devolvió una imagen para el modo noche.");
        frames.push(blob);
        if (index < 3) await new Promise(resolve => setTimeout(resolve, 100));
      }
      const profile = PHOTO_QUALITY_PRESETS[qualityKey] || PHOTO_QUALITY_PRESETS.high;
      return {
        frames,
        exposureUsed,
        exposureAdjusted,
        source: this.lastCaptureInfo?.source || (profile.useStillPhoto && this.imageCapture ? "captura fija del sensor" : "fotogramas de cámara")
      };
    } finally {
      try {
        if (exposureAdjusted && track?.readyState === "live") await this.setExposureCompensation(original);
      } catch (error) {
        console.warn("No se pudo restaurar la exposición original después del modo noche.", error);
      }
    }
  }

  stop() {
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    this.imageCapture = null;
    this.photoCapabilities = null;
    this.hardwareZoom = false;
    this.softwareZoom = 1;
    if (this.video) this.video.style.transform = "";
  }
}
