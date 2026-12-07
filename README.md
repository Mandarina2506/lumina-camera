# LUMINA Camera Studio · on-device v1.4

LUMINA es una aplicación web progresiva de cámara y revelado fotográfico. La pantalla principal ahora es una cámara única: captura, proporciones, controles disponibles y acceso contextual al análisis inteligente forman parte del mismo flujo. El editor y la galería siguen siendo herramientas secundarias accesibles desde la barra superior.

## Novedades de v1.4

### Cámara principal unificada
- La aplicación abre directamente en la cámara; se eliminó la introducción y la navegación principal anterior.
- Se eliminó la página independiente «Asistente» y la segunda instancia de cámara. LUMINA utiliza un único flujo de cámara.
- Interfaz inspirada en la jerarquía de la cámara Motorola: visor dominante, controles rápidos en la zona superior, disparador centrado y accesos secundarios compactos.
- Accesos superiores para Cámara, Editor y Galería. Editor y Galería tienen un botón para volver a Cámara.
- La pantalla de captura conserva la cuadrícula, la relación de aspecto y los controles manuales que el navegador permita utilizar.

### Asistencia integrada
- La lectura heurística de iluminación aparece como una franja discreta bajo el visor mientras la cámara está activa.
- Después de capturar o importar una imagen, aparece la acción «Analizar».
- El reconocimiento de escena, composición, iluminación, evaluación y detección de objetos se muestran en un panel inferior superpuesto a la cámara; no constituyen una pestaña o modo de cámara independiente.
- El panel se cierra con el botón de cierre, tocando el fondo o con Escape.
- La fotografía analizada es la misma imagen capturada o importada en la pantalla principal.

### Captura y proporciones
- Relaciones disponibles: Original, 4:3, 16:9, 1:1, 3:2 y 9:16.
- La selección se aplica al JPEG final mediante recorte centrado.
- Se puede repetir la toma, analizarla, enviarla al editor, guardarla en la galería o descargarla.
- Los controles de zoom, compensación de exposición y enfoque solo aparecen cuando el navegador y la cámara los exponen.

### Funciones conservadas
- Clasificación de escenas con MobileNetV2.
- Análisis clásico de luz, composición, contraste, color y nitidez estimada.
- Evaluación orientativa y sugerencias de mejora.
- Detección opcional de objetos con COCO-SSD.
- Editor no destructivo con exposición, contraste, saturación, temperatura, matiz, sombras, luces, viñeta, enfoque visual, curvas RGB y looks.
- Galería en IndexedDB e historial local de análisis.

## Privacidad y funcionamiento sin conexión

Las fotografías se procesan en el navegador. La aplicación no contiene un servicio para subir las fotos a un servidor.

**Primera ejecución de IA:** TensorFlow.js, los modelos y sus pesos se descargan desde repositorios públicos. El service worker intenta guardar los recursos remotos de los hosts configurados. Las inferencias se ejecutan localmente mientras el navegador conserve los modelos en caché. El navegador o Android puede eliminar la caché, por lo que no se garantiza almacenamiento permanente.

La cámara requiere permiso de navegador y HTTPS o `localhost`. El análisis neuronal y la detección opcional requieren conexión durante la primera descarga de sus modelos. La lectura básica de iluminación, el recorte, el editor y la galería se procesan en el dispositivo.

## Ejecutar en VS Code

Abrí la carpeta del proyecto y ejecutá en la terminal:

```bash
python -m http.server 8000
```

Después abrí `http://localhost:8000`. También podés utilizar `npx serve .` si Node.js está instalado.

No abras `index.html` mediante doble clic: la cámara, los módulos JavaScript y el service worker requieren HTTPS o un servidor local.

## Publicar en GitHub Pages

Si el proyecto ya está conectado al repositorio, ejecutá cada línea por separado en la terminal de VS Code:

```bash
git add .
git commit -m "Actualizar LUMINA a v1.4: cámara unificada e interfaz Motorola"
git push
```

En GitHub, comprobá **Settings → Pages → Deploy from a branch → main → /(root)**. Se cambió el nombre de caché del service worker para que la v1.4 no reutilice la caché de la versión anterior.

## Pruebas recomendadas en Android

1. Abrí LUMINA. La pantalla inicial debe ser directamente la cámara, sin una página de bienvenida.
2. Tocá **Abrir cámara** y concedé permiso cuando Android lo solicite.
3. Cambiá las proporciones desde el control superior y probá Original, 4:3, 16:9, 1:1, 3:2 y 9:16.
4. Activá o desactivá la cuadrícula.
5. Abrí Ajustes y comprobá qué controles de zoom, exposición o enfoque expone el navegador.
6. Tomá una fotografía. Deben aparecer las acciones Repetir, Editar, Analizar, Guardar y Descargar.
7. Abrí **Analizar**. El panel de resultados debe deslizarse sobre la misma pantalla de cámara, sin navegar a una segunda cámara.
8. Cerrá el panel con la X, tocando fuera o con Escape.
9. Guardá la fotografía y comprobá que aparece en Galería.
10. Abrí Editor y regresá con **Cámara** en la barra superior.
11. Abrí Galería y regresá con **Cámara**.
12. Al salir de Cámara hacia Editor o Galería, el flujo de vídeo debe detenerse.

## Limitaciones conocidas

- La apariencia y los controles manuales disponibles dependen del navegador y el dispositivo. La aplicación web no puede garantizar acceso a todos los controles nativos de Motorola.
- El recorte de aspecto es centrado; no incluye todavía un marco de recorte que se pueda mover con el dedo.
- La lectura en directo estima iluminación mediante muestreo de píxeles; no identifica sujetos ni reemplaza un fotómetro.
- MobileNetV2 devuelve etiquetas probables, no una comprensión completa de la escena.
- COCO-SSD reconoce un conjunto limitado de categorías y puede omitir objetos pequeños u ocultos.
- La galería almacena las fotos dentro de LUMINA, no directamente en la aplicación Galería de Android. Usá **Descargar** para exportar el archivo.

## Tecnologías

- TensorFlow.js: https://www.tensorflow.org/js
- TensorFlow.js MobileNet: https://github.com/tensorflow/tfjs-models/tree/master/mobilenet
- TensorFlow.js COCO-SSD: https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd
