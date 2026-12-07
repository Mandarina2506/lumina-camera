# LUMINA Camera Studio · on-device v1.2

LUMINA es una PWA de cámara y revelado fotográfico con procesamiento en el navegador. No tiene cuentas, backend propio, API key ni servicio de pago.

## Novedades de v1.2

### Interfaz reorganizada
- Navegación principal por Cámara, Editor y Galería.
- En teléfonos, navegación fija inferior con áreas táctiles más cómodas.
- Análisis dividido en cuatro vistas: Escena, Composición, Luz y Puntaje.
- Editor dividido en cinco categorías: Luz, Color, Detalle, Curvas y Looks.
- Vista previa del editor persistente junto a los controles en pantallas grandes.
- Controles de edición ocultos por categoría para evitar desplazamientos excesivos.

### Análisis fotográfico mejorado
- Reconocimiento de objetos y etiquetas con MobileNetV2 en el dispositivo.
- Centro de peso visual estimado y consejo de encuadre.
- Estimación de horizonte o línea horizontal dominante.
- Comparación de simetría aproximada en los ejes vertical y horizontal.
- Orientación de líneas dominantes como guía de lectura visual.
- Análisis regional para alertar sobre posible contraluz e iluminación desigual.
- Estimación de dominante de color (cálida, fría, verdosa, magenta o neutra).
- Modo de aprendizaje: explicación de la principal oportunidad de mejora.
- Historial local de hasta 20 análisis.

**Alcance real del análisis:** los valores de horizonte, simetría, líneas, centro visual, nitidez y exposición son heurísticas calculadas a partir de píxeles reducidos. No son un detector de horizonte, una segmentación de sujetos ni una medición calibrada. Pueden confundirse con bordes de edificios, objetos, vegetación o patrones. MobileNet clasifica etiquetas de ImageNet y no comprende una escena como lo hace una persona.

### Cámara, editor y galería
- Cámara trasera preferida y captura desde el navegador.
- Importación de imágenes.
- Galería privada mediante IndexedDB.
- Brillo, contraste, saturación, temperatura y matiz.
- Control separado de sombras y altas luces.
- Viñeta y enfoque visual.
- Curvas tonales editables para RGB, rojo, verde y azul.
- Looks rápidos y exportación JPEG sin sobrescribir el original.

## Privacidad y funcionamiento sin conexión

Las fotografías se procesan en el navegador. El clasificador recibe un `canvas` local; la aplicación no incluye una función para subir fotos a un servidor.

**Primer uso de IA:** TensorFlow.js, MobileNet y los pesos del modelo se descargan desde repositorios públicos cuando se ejecuta el primer análisis neuronal. El service worker intenta guardarlos en la caché del navegador. Luego, el reconocimiento puede funcionar sin conexión mientras el navegador conserve esos recursos. Android o el navegador pueden borrar la caché, por lo que no se garantiza almacenamiento permanente.

La PWA puede funcionar sin conexión para la cámara (con permisos previamente concedidos), el editor, la galería y el análisis clásico. La primera descarga del runtime y del modelo neuronal requiere internet.

## Requisitos
- Navegador moderno con WebAssembly/WebGL.
- HTTPS o `localhost` para acceder a la cámara.
- Conexión durante la primera carga del motor y del modelo de IA.
- Memoria disponible para ejecutar MobileNetV2. En teléfonos modestos, la clasificación puede tardar.

## Ejecutar en VS Code

Abrí la carpeta del proyecto y en la terminal ejecutá:

```bash
python -m http.server 8000
```

Después visitá `http://localhost:8000`. También podés usar `npx serve .` si Node.js está instalado.

No abras `index.html` con doble clic: los módulos JavaScript y el service worker necesitan un servidor local.

## Publicar en GitHub Pages

Si el proyecto ya está conectado al repositorio, ejecutá cada línea por separado en la terminal de VS Code:

```bash
git add .
git commit -m "Actualizar LUMINA a v1.2: análisis fotográfico y nueva interfaz"
git push
```

En GitHub, comprobá **Settings → Pages → Deploy from a branch → main → /(root)**. La aplicación se publica desde la misma URL, sin necesidad de cambiar la configuración.

## Pruebas recomendadas en Android

1. Abrí la URL HTTPS desde Chrome y comprobá la navegación inferior.
2. Activá la cámara, capturá una fotografía e importá otra desde la galería.
3. Ejecutá el análisis y recorré Escena, Composición, Luz y Puntaje.
4. Revisá la predicción neuronal y sus etiquetas alternativas.
5. Abrí el Editor y probá cada categoría de controles.
6. Cambiá de pestaña y comprobá que la fotografía y los ajustes sigan presentes.
7. Guardá una edición y verificá que aparezca en Galería.
8. Volvé a cargar la PWA y verificá que la galería y el historial continúen guardados.
9. Después de la primera descarga completa del modelo, activá el modo avión y probá el reconocimiento. El resultado depende de que el navegador conserve la caché.

## Limitaciones de cámara

El navegador no garantiza controles manuales de ISO, velocidad de obturación, enfoque óptico o balance de blancos. Esos controles dependen del soporte del navegador y del dispositivo; para acceso completo a Camera2/CameraX sería necesaria una aplicación Android nativa.

La galería guarda dentro del almacenamiento de LUMINA, no directamente en la aplicación Galería de Android. Exportá las fotos importantes fuera de la PWA.

## Tecnologías

- TensorFlow.js: https://www.tensorflow.org/js
- TensorFlow.js MobileNet: https://github.com/tensorflow/tfjs-models/tree/master/mobilenet
