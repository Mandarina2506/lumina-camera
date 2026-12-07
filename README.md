# LUMINA Camera Studio · v1.8

La interfaz principal sigue siendo una única cámara. La v1.8 añade HDR por horquillado de exposición, modo Noche por fusión de ráfaga, seguimiento facial en vivo y zoom con distinción entre ajuste nativo y recorte digital.

## Novedades de v1.8

### HDR de tres exposiciones

- Toma tres fotografías con compensaciones de exposición distintas y combina localmente las áreas mejor expuestas.
- Solo se habilita si el navegador expone `exposureCompensation` con al menos tres niveles distintos. No se simula HDR cuando no existe control de exposición real.
- La exposición original se restaura al terminar, incluso si una captura falla.
- La fusión alinea desplazamientos pequeños entre fotogramas. Los sujetos u objetos en movimiento pueden generar artefactos.
- Para controlar el consumo de memoria en teléfonos, la salida HDR/Noche limita el lado mayor a 2200 px. Se conserva el nivel de compresión JPEG del perfil elegido.

### Modo Noche

- Captura cuatro fotogramas consecutivos y los combina localmente para reducir ruido en zonas estáticas.
- Si el dispositivo expone compensación de exposición y acepta el ajuste, aplica un aumento moderado durante la ráfaga y restaura el valor original.
- La fusión intenta alinear pequeños movimientos de cámara y conserva el primer fotograma en áreas con movimiento local para reducir dobles contornos.
- Mantené el teléfono quieto. No es un modo nocturno nativo: el navegador no permite controlar de forma universal ISO y velocidad de obturación. Los sujetos en movimiento pueden quedar menos definidos.

### Seguimiento facial en vivo

- El botón **Rostros** activa la detección facial desde la cámara.
- Carga el detector facial local sin iniciar la segmentación de fondo.
- Sigue el rostro de mayor tamaño o permite tocar otro rostro para fijarlo.
- Usa el centro del rostro seguido como punto de interés al disparar.
- No identifica a las personas. Solo localiza rostros en cada fotograma. Se detiene al salir de Cámara o al activar la guía general de composición para evitar ejecutar dos detectores a la vez.

### Zoom mejorado

- Si el dispositivo expone `zoom` en `MediaTrackCapabilities`, LUMINA usa el control nativo.
- Si no, ofrece zoom digital hasta 3× mediante recorte y lo identifica como tal. El zoom digital reduce el detalle disponible.
- La vista previa y la fotografía final usan el mismo factor de zoom.

## Funciones conservadas de versiones anteriores

- Cámara unificada estilo Motorola, con relación Original, 4:3, 16:9, 1:1, 3:2 y 9:16.
- Selector de calidad Ahorro, Estándar, Alta y Máxima. Cuando `ImageCapture` está disponible, los perfiles altos solicitan una foto fija al sensor; en caso contrario, usan el fotograma de vídeo y muestran las dimensiones efectivas.
- Guía de composición, autoencuadre y detección de objetos.
- Clasificación de escenas con MobileNetV2.
- Perfiles AURA (retrato) y TERRA (paisaje), recomendaciones de looks y editor de luz, color, detalle y curvas.
- Detección facial en fotografías y separación de persona/fondo para desenfoque de retrato.
- Galería local, historial de análisis y compartir mediante Web Share API cuando está disponible.

## Privacidad y modelos

Las fotografías se procesan dentro del navegador. No se envían a servidores externos. TensorFlow.js y los archivos de los modelos públicos se descargan desde jsDelivr cuando se usan por primera vez; el service worker intenta almacenarlos en caché cuando el navegador lo permite. La caché puede ser eliminada por Android o por el navegador.

## Ejecutar en Visual Studio Code

Desde la carpeta del proyecto, ejecutá:

```bash
python -m http.server 8000
```

Abrí `http://localhost:8000`. La cámara y el service worker requieren HTTPS o localhost; no abras `index.html` mediante doble clic.

## Publicar en GitHub Pages

Extraé el ZIP sobre la carpeta raíz del repositorio, reemplazando los archivos anteriores. Después ejecutá cada comando por separado en la terminal:

```bash
git add .
git commit -m "Actualizar LUMINA a v1.8: HDR, noche, seguimiento facial y zoom"
git push
```

El service worker usa el nombre de caché `lumina-shell-v1-8` para reemplazar los archivos anteriores.

## Pruebas recomendadas en Android

1. Abrí Cámara y comprobá si HDR queda habilitado. Si está deshabilitado, el navegador no expone un rango suficiente de compensación de exposición.
2. En HDR, fotografiá una escena con luces y sombras, manteniendo el teléfono estable durante las tres tomas.
3. En Noche, fotografiá una escena quieta y mantené el dispositivo inmóvil durante las cuatro tomas.
4. Activá **Rostros**, verificá el recuadro y tocá otro rostro para cambiar el seguimiento.
5. Mové el zoom entre 1× y 3× y comprobá si se identifica como nativo o digital.
6. Abrí una foto resultante en la galería y comprobá sus dimensiones.
7. Importá o capturá un retrato, entrá al editor y probá detección facial y desenfoque del fondo.
8. Recargá la aplicación y verificá que la calidad seleccionada siga guardada.

## Limitaciones conocidas

- El HDR depende de `MediaStreamTrack.getCapabilities().exposureCompensation` y `applyConstraints()`. No todos los navegadores o cámaras exponen estos ajustes.
- `ImageCapture.takePhoto()` se usa cuando está disponible. Si no, las ráfagas se extraen del vídeo, con la resolución negociada por el navegador.
- HDR/Noche limita el lado mayor de la salida a 2200 px para evitar un uso excesivo de memoria. No genera RAW ni conserva toda la resolución del sensor en estos modos.
- El modo Noche no controla manualmente ISO ni obturación. Reduce ruido principalmente en zonas estáticas y puede fallar con sujetos en movimiento.
- La alineación de fotogramas es traslacional y local; no corrige perspectiva ni movimiento complejo.
- El zoom nativo solo está disponible cuando el navegador lo expone. El zoom digital recorta la imagen y no crea detalle.
- El seguimiento facial no reconoce identidades. Puede perder rostros pequeños, de perfil, tapados o en poca luz.
- La detección facial y la segmentación pueden fallar con sujetos lejanos o escenas complejas.
- La resolución solicitada a la cámara no es una garantía: depende del navegador y del dispositivo.
- Las pruebas estáticas y sintéticas no sustituyen la prueba física en el Motorola G77.

## Referencias técnicas

- MediaStream Image Capture API: https://developer.mozilla.org/docs/Web/API/MediaStream_Image_Capture_API
- ImageCapture `takePhoto()`: https://developer.mozilla.org/docs/Web/API/ImageCapture/takePhoto
- `getPhotoCapabilities()`: https://developer.mozilla.org/docs/Web/API/ImageCapture/getPhotoCapabilities
- TensorFlow.js Face Detection: https://github.com/tensorflow/tfjs-models/tree/master/face-detection
- TensorFlow.js Body Segmentation: https://github.com/tensorflow/tfjs-models/tree/master/body-segmentation
