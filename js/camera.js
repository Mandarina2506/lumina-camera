export function getCenteredCrop(sourceWidth, sourceHeight, aspect = "original", focalPoint = null, zoom = 1) {
  if (!sourceWidth || !sourceHeight) throw new Error("La cámara todavía no está lista.");
  const ratios = {
    "4:3": 4 / 3,
    "16:9": 16 / 9,
    "1:1": 1,
    "3:2": 3 / 2,
    "9:16": 9 / 16
  };
  const targetRatio = aspect === "original" ? sourceWidth / sourceHeight : ratios[aspect];
  if (!targetRatio) throw new Error("Relación de aspecto no válida.");

  const sourceRatio = sourceWidth / sourceHeight;
  let sx = 0, sy = 0, sw = sourceWidth, sh = sourceHeight;
  if (sourceRatio > targetRatio) {
    sw = sourceHeight * targetRatio;
    sx = (sourceWidth - sw) / 2;
  } else if (sourceRatio < targetRatio) {
    sh = sourceWidth / targetRatio;
    sy = (sourceHeight - sh) / 2;
  }
  const safeZoom = Math.max(1, Math.min(1.35, Number(zoom) || 1));
  if (safeZoom > 1) {
    sw /= safeZoom;
    sh /= safeZoom;
  }
  const centerX = Number.isFinite(focalPoint?.x) ? Math.max(0, Math.min(1, focalPoint.x)) * sourceWidth : sourceWidth / 2;
  const centerY = Number.isFinite(focalPoint?.y) ? Math.max(0, Math.min(1, focalPoint.y)) * sourceHeight : sourceHeight / 2;
  sx = Math.max(0, Math.min(sourceWidth - sw, centerX - sw / 2));
  sy = Math.max(0, Math.min(sourceHeight - sh, centerY - sh / 2));
  return {
    sx: Math.round(sx), sy: Math.round(sy),
    sw: Math.round(sw), sh: Math.round(sh),
    width: Math.round(sw), height: Math.round(sh),
    aspect: targetRatio
  };
}

export class CameraController {
  constructor(video, canvas) {
    this.video = video;
    this.canvas = canvas;
    this.stream = null;
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Este navegador no permite acceder a la cámara. Abrí LUMINA mediante HTTPS o localhost.");
    }
    this.stop();
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      },
      audio: false
    });
    this.video.srcObject = this.stream;
    await this.video.play();
  }

  getTrack() {
    return this.stream?.getVideoTracks?.()[0] || null;
  }

  getCapabilities() {
    const track = this.getTrack();
    try {
      return track?.getCapabilities?.() || {};
    } catch {
      return {};
    }
  }

  getSettings() {
    const track = this.getTrack();
    try {
      return track?.getSettings?.() || {};
    } catch {
      return {};
    }
  }

  async setControl(name, value) {
    const track = this.getTrack();
    if (!track?.applyConstraints) throw new Error("Este dispositivo no permite modificar ese ajuste.");
    await track.applyConstraints({ advanced: [{ [name]: value }] });
    return this.getSettings();
  }

  capture(aspect = "original", focalPoint = null, zoom = 1) {
    if (!this.video.videoWidth || !this.video.videoHeight) return Promise.resolve(null);
    const crop = getCenteredCrop(this.video.videoWidth, this.video.videoHeight, aspect, focalPoint, zoom);
    this.canvas.width = crop.width;
    this.canvas.height = crop.height;
    const context = this.canvas.getContext("2d", { alpha: false });
    if (!context) return Promise.reject(new Error("No se pudo preparar la imagen de captura."));
    context.drawImage(
      this.video,
      crop.sx, crop.sy, crop.sw, crop.sh,
      0, 0, this.canvas.width, this.canvas.height
    );
    return new Promise((resolve, reject) => {
      this.canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error("El navegador no pudo generar la fotografía."));
      }, "image/jpeg", 0.95);
    });
  }

  stop() {
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
  }
}
