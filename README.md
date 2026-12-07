# LUMINA Camera Studio · on-device v1.6

LUMINA v1.6 amplía los perfiles fotográficos locales y conecta el flujo de edición con el menú nativo de compartir de Android cuando el navegador lo permite.

## Novedades de v1.6

### 1. Perfiles fotográficos personalizables
- Dos perfiles originales de LUMINA: **AURA · Retrato editorial** y **TERRA · Paisaje natural**.
- Cada perfil ofrece encuadres de firma (equilibrado, cercano/ambiental o amplio/detalle).
- Se puede elegir un revelado: automático según el perfil, natural, película cálida, cinemático o monocromo.
- Una vista previa explica qué receta se aplicará antes de ejecutarla.
- Las preferencias se guardan en `localStorage` de ese navegador y no se envían a ningún servidor.
- En retrato, COCO-SSD intenta localizar una persona para centrar el recorte. Si no encuentra una persona, el perfil sigue aplicándose sin ese recorte inteligente.
- En paisaje, se usa el encuadre seleccionado y la detección del sujeto en directo, si existe.

### 2. Encuadre y equipo orientativo
- Cada receta muestra un encuadre digital sugerido y su factor de recorte.
- El factor de recorte cambia el campo visual de la fotografía final, pero **no cambia la lente física ni la perspectiva**. La cámara web de un navegador no puede prometer el cambio de módulo óptico en todos los teléfonos.
- El recorte está limitado para evitar acercamientos digitales excesivos.

### 3. Compartir desde LUMINA
- En la vista de fotografía capturada hay un botón **Compartir**.
- En el editor se puede compartir la versión revelada.
- Android puede abrir el menú nativo de compartir mediante Web Share API cuando el navegador expone el envío de archivos.
- Si el navegador no ofrece esa capacidad, LUMINA descarga el JPEG como alternativa.
- Cancelar el menú de compartir no provoca una descarga inesperada.

### 4. Funciones conservadas de v1.5
- Cámara única como pantalla principal y visor de estilo Motorola.
- Guía de composición local, selección de sujeto manteniendo pulsado y autoencuadre.
- Recomendaciones de filtros según escena y métricas locales.
- MobileNetV2 y COCO-SSD con inferencia en el navegador.
- Relación de aspecto Original, 4:3, 16:9, 1:1, 3:2 y 9:16.
- Cuadrícula, zoom, exposición y enfoque cuando el navegador los expone.
- Editor con controles de luz, color, detalle, curvas RGB y looks.
- Galería IndexedDB e historial local.

## Relación con DOKA Cam

DOKA publica guía de composición, autoencuadre, filtros recomendados por escena y perfiles de fotógrafo con estilos propios. LUMINA implementa un flujo inspirado en esas ideas mediante tecnologías web y modelos públicos. No utiliza modelos, código, nombres, diseños ni pesos propietarios de DOKA; tampoco reproduce su entrenamiento ni promete retoque neuronal equivalente.

## Privacidad y modelos

Las fotos se procesan en canvas dentro del navegador. Los modelos públicos y los archivos de runtime se descargan desde repositorios externos la primera vez que se usan; las fotografías no se suben a esos repositorios. Las preferencias de perfil quedan en el almacenamiento local del navegador. Android o el navegador pueden limpiar la caché.

## Ejecutar en VS Code

```bash
python -m http.server 8000
```

Abrí `http://localhost:8000`. La cámara y el service worker requieren HTTPS o localhost; no abras `index.html` mediante doble clic.

## Publicar en GitHub Pages

```bash
git add .
git commit -m "Actualizar LUMINA a v1.6: perfiles y compartir"
git push
```

Se actualizó el nombre de caché del service worker a `lumina-shell-v1-6`.

## Pruebas recomendadas en Android

1. Abrí la cámara y tomá una foto.
2. Elegí **Analizar** y entrá a **Estilo IA**.
3. Alterná AURA y TERRA; probá composición y revelado.
4. Guardá una preferencia, recargá la aplicación y verificá que siga seleccionada.
5. Aplicá el perfil y comprobá la vista del editor.
6. Volvé a la foto capturada y probá **Compartir**.
7. En el editor, probá **Compartir** con una edición activa.
8. Si Android no ofrece compartir archivos en el navegador, verificá que se descargue el JPEG alternativo.

## Limitaciones conocidas

- Los perfiles no son modelos generativos ni sustituyen el procesado propietario de DOKA.
- El detector de personas puede omitir sujetos o confundir categorías.
- El recorte digital no cambia la lente, la distancia focal óptica ni la perspectiva; recortar reduce el número de píxeles disponibles.
- La disponibilidad de Web Share API depende de navegador, sistema, contexto seguro y compatibilidad con archivos.
- La cámara del navegador no expone necesariamente todos los controles nativos ni el cambio de lentes del Motorola.
- La prueba física en el Motorola G77 debe completarse en el dispositivo.

## Tecnologías

- TensorFlow.js: https://www.tensorflow.org/js
- TensorFlow.js MobileNet: https://github.com/tensorflow/tfjs-models/tree/master/mobilenet
- TensorFlow.js COCO-SSD: https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd
- Web Share API: https://developer.mozilla.org/docs/Web/API/Web_Share_API
