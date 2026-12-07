# LUMINA Camera Studio · on-device v1.5

LUMINA v1.5 amplía la cámara unificada con funciones inspiradas en el flujo de DOKA Cam: guía de composición asistida, autoencuadre, filtros recomendados según la escena y perfiles fotográficos de retrato y paisaje. La implementación es propia y prioriza el procesamiento local.

## Novedades de v1.5

### 1. Guía de composición IA en directo
- Se activa desde el botón **Guía IA** de la propia cámara.
- Utiliza COCO-SSD Lite MobileNet para detectar objetos en fotogramas de vídeo, sin subirlos.
- El análisis se realiza de forma espaciada (no en todos los fotogramas) para limitar el uso de CPU/GPU y batería.
- Dibuja un recuadro y un marcador AR sobre el sujeto detectado.
- Mantené pulsado un sujeto dentro del visor para fijarlo cuando haya más de un elemento.
- La guía ofrece una sugerencia de encuadre contextual. Es orientativa, no una garantía de composición artística.

### 2. Autoencuadre
- Puede activarse desde el control **Autoencuadre** mientras la Guía IA está activa.
- Al disparar, utiliza el centro del sujeto detectado para desplazar el recorte final.
- Aplica un acercamiento digital moderado para que el autoencuadre también tenga efecto cuando la proporción seleccionada coincide con la del sensor.
- Conserva la relación de aspecto elegida en la cámara.
- Si no se detecta un sujeto, se utiliza el encuadre central normal.

### 3. Filtros recomendados por escena
- Tras analizar una foto, MobileNetV2 propone una categoría probable.
- LUMINA combina esa categoría con métricas locales de exposición y luz para sugerir hasta tres looks.
- Cada sugerencia explica su intención y se puede aplicar directamente al editor.
- Los looks son ajustes deterministas locales, no modelos generativos.

### 4. Perfiles fotográficos locales
- **Retrato:** intenta localizar una persona con COCO-SSD, centra el recorte suavemente en ella y aplica el look Retrato.
- **Paisaje:** aplica un revelado con detalle y color moderado para escenas amplias.
- Ambos perfiles se pueden afinar después en el editor no destructivo.

### 5. Funciones conservadas
- Cámara única como pantalla principal.
- Relaciones de aspecto Original, 4:3, 16:9, 1:1, 3:2 y 9:16.
- Cuadrícula, zoom, exposición y enfoque cuando el navegador los expone.
- Análisis de escena, luz, composición, evaluación y detección de objetos.
- Editor con exposición, contraste, saturación, temperatura, matiz, sombras, luces, viñeta, enfoque visual, curvas RGB y looks.
- Galería IndexedDB e historial local.

## Qué significa «inspirado en DOKA» y qué no

La página oficial de DOKA describe guía de composición AR, autoencuadre y filtros que se recomiendan según la escena. La ficha de App Store también presenta dos perfiles fotográficos IA (uno de retrato y otro de paisaje), con estilos de composición y retoque. LUMINA implementa funciones equivalentes de flujo con tecnología web y modelos públicos locales, pero **no utiliza el modelo propietario de DOKA, no reproduce su código ni su entrenamiento y no genera un retoque neuronal profesional**. Los perfiles de LUMINA combinan detección, recorte y ajustes predefinidos.

Referencias de producto:
- https://www.yindoka.com/official/
- https://apps.apple.com/app/doka-cam/id6751240418

## Privacidad y funcionamiento sin conexión

Las fotografías y los fotogramas se procesan en canvas dentro del navegador. LUMINA no contiene una función para subir fotos a un servidor.

**Primera ejecución de IA:** TensorFlow.js, los archivos de COCO-SSD/MobileNet y sus pesos se descargan desde repositorios públicos. El service worker intenta guardar recursos remotos de los hosts configurados. Las inferencias ocurren localmente mientras el navegador conserve los modelos en caché. Android o el navegador pueden borrar la caché, por lo que no se garantiza almacenamiento permanente.

La guía en directo carga COCO-SSD solo cuando el usuario la activa. Los filtros inteligentes se calculan después del análisis de escena. La aplicación puede funcionar con análisis técnico básico aunque los modelos neuronales no estén disponibles.

## Ejecutar en VS Code

Abrí la carpeta del proyecto y ejecutá en la terminal:

```bash
python -m http.server 8000
```

Después abrí `http://localhost:8000`. También podés utilizar `npx serve .` si Node.js está instalado.

No abras `index.html` mediante doble clic: la cámara, los módulos JavaScript y el service worker requieren HTTPS o `localhost`.

## Publicar en GitHub Pages

Si el proyecto ya está conectado al repositorio, ejecutá cada línea por separado en la terminal de VS Code:

```bash
git add .
git commit -m "Actualizar LUMINA a v1.5: composición IA y filtros inteligentes"
git push
```

En GitHub, comprobá **Settings → Pages → Deploy from a branch → main → /(root)**. Se actualizó la versión de caché del service worker para que el navegador no reutilice la aplicación v1.4.

## Pruebas recomendadas en Android

1. Abrí la cámara y concedé permiso.
2. Activá **Guía IA**. En el primer uso, permití la descarga del motor local.
3. Apuntá a una persona u objeto común y esperá la detección del recuadro.
4. Con varios elementos, mantené pulsado sobre el sujeto principal para seleccionarlo.
5. Activá **Autoencuadre** y tomá una foto. Comprobá que el archivo se guarda con la proporción elegida y el sujeto más cerca del centro.
6. Tomá otra foto y seleccioná **Analizar**.
7. Abrí **Estilo IA** y aplicá una de las recomendaciones.
8. Probá los perfiles **Retrato** y **Paisaje**. Retrato intentará recortar alrededor de una persona detectada.
9. Afiná los resultados en Editor y guardalos en Galería.
10. Cerrá y volvé a abrir la aplicación para comprobar persistencia.

## Limitaciones conocidas

- La cámara web no expone todos los controles nativos de Motorola. La disponibilidad depende del navegador, el sistema y el controlador de cámara.
- La detección de objetos está limitada a las clases de COCO-SSD y puede confundirse u omitir sujetos.
- El análisis de vídeo se ejecuta de forma espaciada y puede causar consumo adicional de batería/calor en teléfonos menos potentes. Se puede apagar cuando no se necesita.
- El autoencuadre desplaza y recorta la imagen; no cambia físicamente la lente ni la perspectiva óptica.
- Los looks son ajustes locales predefinidos basados en señales de escena; no son filtros neuronales exclusivos ni retoque generativo.
- Los perfiles Retrato/Paisaje no equivalen a un fotógrafo humano ni a un modelo especializado entrenado con fotografías profesionales.
- El navegador puede eliminar la caché de modelos y pedir una descarga nueva.
- La galería almacena las fotos dentro de LUMINA, no directamente en la aplicación Galería de Android. Usá **Descargar** para exportar el archivo.

## Tecnologías

- TensorFlow.js: https://www.tensorflow.org/js
- TensorFlow.js MobileNet: https://github.com/tensorflow/tfjs-models/tree/master/mobilenet
- TensorFlow.js COCO-SSD: https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd
