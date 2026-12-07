# LUMINA Camera Studio · on-device v1.7

LUMINA v1.7 suma una selección real de calidad de captura y un estudio de retrato con detección facial y separación de persona/fondo. La cámara principal sigue siendo una sola pantalla, con las herramientas secundarias dentro del editor.

## Novedades de v1.7

### 1. Calidad de fotografía

El selector se encuentra en **Calidad y controles de cámara**:

| Perfil | Resolución solicitada | Compresión JPEG |
|---|---:|---:|
| Ahorro | 1280 × 720 | 0.76 |
| Estándar | 1920 × 1080 | 0.86 |
| Alta | 2560 × 1440; hasta 4000 px en el lado mayor | 0.93 |
| Máxima | 3840 × 2160; hasta 6000 px en el lado mayor | 0.98 |

- En los perfiles Alta y Máxima, cuando el navegador ofrece `ImageCapture`, LUMINA solicita `imageWidth` e `imageHeight` según las capacidades publicadas por la cámara y el límite del perfil. La captura fija puede tener más resolución que el fotograma de vista previa.
- Para no cargar innecesariamente el análisis en directo, la vista previa se mantiene en 1080p cuando se puede capturar una foto fija por separado. La fotografía final se solicita al sensor con el tamaño configurado.
- Cuando `ImageCapture` no está disponible o falla, LUMINA usa el fotograma del flujo de cámara. En ese caso pide la resolución de vídeo del perfil y muestra el tamaño real; no inventa píxeles ni amplía artificialmente una toma pequeña.
- La resolución indicada por las restricciones de cámara es una solicitud, no una garantía. El navegador y el dispositivo eligen una resolución compatible; LUMINA muestra la resolución efectiva cuando se captura.
- El JPEG se genera en el dispositivo. Los perfiles de mayor calidad pueden consumir más memoria y producir archivos más grandes.
- El lado mayor de la salida está limitado a 1600, 2560, 4000 o 6000 px según el perfil para evitar exportaciones desmesuradas.
- La preferencia de calidad se conserva en `localStorage`.

### 2. Retrato inteligente

En el editor hay una nueva categoría **Retrato**:

- Detección facial local mediante TensorFlow.js Face Detection (MediaPipe Face Detector).
- Recuento orientativo de rostros detectados.
- Segmentación de persona/fondo mediante TensorFlow.js Body Segmentation (MediaPipe Selfie Segmentation).
- Control de intensidad del desenfoque de fondo tipo bokeh.
- El efecto genera una nueva imagen para el editor; la fotografía original se mantiene intacta.
- El perfil AURA prioriza el centro del rostro detectado para el recorte. Si no se detecta un rostro, recurre a la detección general de personas.

La segmentación Selfie está orientada principalmente a personas prominentes y relativamente cercanas. Puede fallar con sujetos lejanos, varias personas, cabello fino, transparencias, mascotas u objetos que se parecen al contorno humano. El bokeh generado por software no equivale al desenfoque óptico de una lente.

### 3. Funciones conservadas

- Cámara única estilo Motorola, relación de aspecto Original, 4:3, 16:9, 1:1, 3:2 y 9:16.
- Guía de composición local, selección de sujeto y autoencuadre.
- Zoom, exposición y enfoque cuando el navegador los expone.
- Clasificación MobileNetV2 y detección COCO-SSD local.
- Recomendaciones de looks y perfiles AURA (retrato) / TERRA (paisaje).
- Editor de luz, color, detalle, curvas y looks.
- Galería IndexedDB, historial y compartir mediante Web Share API cuando está disponible.

## Privacidad y modelos

Las imágenes se procesan en memoria dentro del navegador y se guardan en IndexedDB/localStorage solo cuando el usuario lo solicita o la función lo requiere. Los archivos públicos de TensorFlow.js y los modelos se descargan desde jsDelivr/Google cuando se usan por primera vez. Las fotografías no se envían a esos servidores. El service worker intenta almacenar los recursos remotos cuando el navegador lo permite; la caché puede ser limpiada por Android o el navegador.

## Ejecutar en VS Code

```bash
python -m http.server 8000
```

Abrí `http://localhost:8000`. La cámara y el service worker requieren HTTPS o localhost; no abras `index.html` mediante doble clic.

## Publicar en GitHub Pages

```bash
git add .
git commit -m "Actualizar LUMINA a v1.7: calidad y retrato inteligente"
git push
```

El service worker usa el nombre de caché `lumina-shell-v1-7` para que los archivos locales anteriores se reemplacen.

## Pruebas recomendadas en Android

1. Abrí la cámara y elegí Ahorro, Estándar, Alta o Máxima.
2. Tomá una foto con cada perfil y compará las dimensiones mostradas y el tamaño del archivo.
3. Comprobá que Alta/Máxima usen captura fija del sensor si el navegador expone `ImageCapture`; en caso contrario debe indicar fotograma de cámara.
4. Importá o capturá un retrato, entrá al editor y abrí **Retrato**.
5. Tocá **Detectar rostro y fondo**, comprobá el recuento y mové el control de desenfoque.
6. Aplicá el efecto y guardá la fotografía editada en la galería.
7. Comprobá que la fotografía original de la captura siga intacta.
8. Recargá la app y verificá que la calidad preferida se conserve.

## Limitaciones conocidas

- `getUserMedia` negocia la resolución con el navegador; `ideal` no obliga al dispositivo a entregar un tamaño concreto.
- `ImageCapture.takePhoto(photoSettings)` depende de la compatibilidad de navegador/dispositivo y puede fallar; LUMINA intenta primero el tamaño solicitado y luego la captura fija predeterminada, antes de recurrir al fotograma del vídeo.
- La resolución final se limita por perfil para controlar el uso de memoria. La compresión JPEG no recupera detalle perdido por el sensor o la óptica.
- La detección facial puede omitir rostros pequeños, de perfil, tapados o con poca luz.
- Selfie Segmentation está pensada para personas prominentes y cercanas; no separa con precisión todos los objetos ni todos los tipos de escena.
- El desenfoque es una simulación de profundidad por segmentación, no bokeh óptico ni reconstrucción real de profundidad.
- Los controles del teléfono y el rendimiento dependen de cámara, navegador, GPU, memoria y temperatura del dispositivo.
- Falta completar la prueba física en el Motorola G77; las validaciones del proyecto no sustituyen esa comprobación.

## Referencias técnicas

- TensorFlow.js Face Detection: https://github.com/tensorflow/tfjs-models/tree/master/face-detection
- TensorFlow.js Body Segmentation: https://github.com/tensorflow/tfjs-models/tree/master/body-segmentation
- MediaStream Image Capture API: https://developer.mozilla.org/docs/Web/API/MediaStream_Image_Capture_API
- ImageCapture `takePhoto()`: https://developer.mozilla.org/docs/Web/API/ImageCapture/takePhoto
