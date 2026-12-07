# LUMINA Camera Studio · on-device v1.3

LUMINA es una PWA de cámara y revelado fotográfico que procesa las imágenes dentro del navegador. No tiene cuentas, backend propio, API key ni servicio de pago.

## Novedades de v1.3

### Modo Captura independiente
- Nueva sección **Captura**, separada del Asistente fotográfico.
- Interfaz directa para activar la cámara, tomar, repetir, guardar en la galería local o descargar.
- Relaciones de aspecto: Original, 4:3, 16:9, 1:1, 3:2 y 9:16.
- La relación seleccionada se aplica al archivo JPEG final mediante un recorte centrado; no es solo una máscara visual de la vista previa.
- Cuadrícula de tercios que se puede activar o desactivar.
- Vista previa que adapta su forma a la relación elegida.

### Controles de cámara compatibles
- La sección Captura consulta las capacidades expuestas por el navegador y el dispositivo.
- Si están disponibles, muestra zoom, compensación de exposición y modo de enfoque.
- Los controles que el dispositivo no expone permanecen ocultos. No se simula acceso a ISO, velocidad de obturación ni controles que el navegador no ofrece.

### Asistencia en directo
- Muestreo local de una versión pequeña de la vista de cámara para estimar brillo, zonas oscuras y altas luces.
- Consejos breves para escenas que parecen demasiado oscuras, muy luminosas o con contraste pronunciado.
- Las sugerencias son heurísticas de exposición, no una evaluación neuronal ni una lectura semántica de la escena.

### Detección de sujetos y objetos
- Nueva vista **Sujetos** dentro del Asistente.
- Detector opcional COCO-SSD con la variante lite MobileNetV2.
- Muestra cajas de localización, etiqueta y confianza estimada.
- El modelo adicional se descarga solamente cuando se pulsa el botón de detección; la inferencia se ejecuta en el navegador.
- Reconoce categorías comunes de COCO, no cualquier objeto ni todas las especies, productos o elementos arquitectónicos.

### Se mantienen las funciones de v1.2
- Reconocimiento de etiquetas con MobileNetV2.
- Análisis clásico de luz, composición, contraste, color y nitidez estimada.
- Sugerencias de composición e iluminación y evaluación orientativa.
- Editor no destructivo con controles por categorías, curvas RGB y looks.
- Galería privada en IndexedDB e historial local de análisis.

## Privacidad y funcionamiento sin conexión

Las fotografías se procesan en el navegador. El clasificador y el detector reciben imágenes mediante `canvas` local; la aplicación no contiene una función para subir fotos a servidores.

**Primera ejecución de IA:** TensorFlow.js, los modelos y sus pesos se descargan desde repositorios públicos. El service worker intenta guardar los recursos remotos que pasan por los hosts configurados. Después, las inferencias pueden funcionar sin conexión mientras el navegador conserve esos recursos. El navegador o Android puede borrar su caché, así que no se garantiza almacenamiento permanente de los modelos.

El modo Captura, la cámara del Asistente, el editor, la galería y el análisis clásico no requieren que las imágenes se envíen a internet. El primer uso de cada modelo requiere conexión.

## Requisitos
- Navegador moderno con soporte para `getUserMedia`, Canvas y módulos JavaScript.
- HTTPS o `localhost` para el permiso de cámara.
- Conexión durante la primera descarga de cada modelo de IA.
- Memoria libre suficiente. La detección de objetos añade carga de memoria y procesamiento; es opcional y se ejecuta bajo demanda.

## Ejecutar en VS Code

Abrí la carpeta del proyecto y en la terminal ejecutá:

```bash
python -m http.server 8000
```

Después visitá `http://localhost:8000`. También podés usar `npx serve .` si Node.js está instalado.

No abras `index.html` con doble clic: la cámara, los módulos y el service worker necesitan HTTPS o un servidor local.

## Publicar en GitHub Pages

Si el proyecto ya está conectado al repositorio, ejecutá cada línea por separado en la terminal de VS Code:

```bash
git add .
git commit -m "Actualizar LUMINA a v1.3: captura independiente y detección de sujetos"
git push
```

En GitHub, comprobá **Settings → Pages → Deploy from a branch → main → /(root)**.

## Pruebas recomendadas en Android

1. Abrí la PWA y entrá en **Captura**.
2. Activá la cámara y probá Original, 4:3, 16:9, 1:1, 3:2 y 9:16.
3. Tomá una foto con cada proporción y comprobá las dimensiones del archivo descargado; la proporción debe coincidir con la elegida.
4. Guardá una captura en Galería y verificá que aparezca allí.
5. Comprobá la cuadrícula y la asistencia de iluminación en directo.
6. Abrí **Controles del dispositivo**. La presencia de zoom, exposición o enfoque depende de lo que el navegador exponga en el Motorola G77.
7. En **Asistente**, importá una foto, ejecutá el análisis y abrí **Sujetos**.
8. Ejecutá la detección opcional y comprobá las cajas y etiquetas.
9. Después de descargar el modelo COCO-SSD, activá modo avión y repetí la detección para verificar si el navegador conservó la caché.
10. Probá cambiar entre Captura, Asistente, Editor y Galería: al salir de Captura, el flujo de cámara debe detenerse.

## Limitaciones conocidas

- Los controles manuales dependen del navegador, el dispositivo y la cámara seleccionada.
- El recorte de aspecto es centrado. No incorpora todavía un marco de recorte que se pueda mover con el dedo.
- Las sugerencias en directo estiman iluminación mediante muestreo de píxeles; no identifican sujetos ni sustituyen un fotómetro.
- COCO-SSD usa un catálogo limitado de clases y puede omitir objetos pequeños u ocultos.
- La galería guarda en el almacenamiento de LUMINA, no directamente en la aplicación Galería de Android. Usá **Descargar** para exportar la fotografía.

## Tecnologías

- TensorFlow.js: https://www.tensorflow.org/js
- TensorFlow.js MobileNet: https://github.com/tensorflow/tfjs-models/tree/master/mobilenet
- TensorFlow.js COCO-SSD: https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd
