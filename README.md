# LUMINA Camera Studio · on-device v1.1

LUMINA es una PWA de cámara y revelado fotográfico con procesamiento en el navegador. No tiene cuentas, backend propio, API key ni servicio de pago.

## Qué incorpora esta versión

### Cámara y almacenamiento
- Cámara trasera preferida y captura desde el navegador.
- Importación de imágenes.
- Galería privada mediante IndexedDB.
- Historial de hasta 20 análisis, guardado en el almacenamiento local del navegador.

### Reconocimiento de escenas con IA
- Clasificación neuronal con MobileNetV2 (TensorFlow.js), ejecutada en el dispositivo.
- La clasificación busca indicios de paisaje, arquitectura, comida, mascotas/animales y retrato.
- Se muestran la etiqueta reconocida y la puntuación que asignó el modelo.

**Alcance real del clasificador:** MobileNet está entrenado para clasificar categorías de ImageNet, no es un modelo especializado de escenas fotográficas. LUMINA agrupa algunas de sus etiquetas en las cinco familias anteriores. Por eso el resultado es orientativo: puede reconocer un objeto sin comprender toda la escena, y no siempre podrá clasificar una fotografía como retrato o paisaje.

### Asistentes de composición e iluminación
- Estimación del centro de actividad visual a partir de bordes y color. No es detección de personas ni segmentación del sujeto.
- Sugerencias de encuadre basadas en el peso visual estimado y la regla de los tercios.
- Lectura de brillo, contraste, saturación, sombras profundas, altas luces y nitidez aproximada.
- Evaluación orientativa de composición, iluminación, nitidez y color, con puntuación global.

### Editor avanzado
- Brillo, contraste, saturación y temperatura.
- Matiz verde/magenta.
- Control separado de sombras y altas luces.
- Viñeta y enfoque visual.
- Curvas tonales editables para RGB, rojo, verde y azul. Los dos puntos interiores se arrastran con el dedo o el mouse.
- Looks rápidos y exportación JPEG sin sobrescribir el original.

## Privacidad y funcionamiento sin conexión

Las fotografías se procesan en el navegador. El código de clasificación recibe un `canvas` local; no hay una función que envíe las imágenes a un servidor.

**Primer uso de IA:** para no inflar el ZIP con varios megabytes de runtime y pesos, TensorFlow.js, MobileNet y el modelo se descargan desde repositorios públicos cuando se ejecuta el primer análisis con IA. El service worker intenta guardar esos recursos en la caché del navegador. Una vez descargados, el reconocimiento puede funcionar sin conexión mientras el navegador conserve esa caché. El navegador o Android pueden eliminarla; por eso no se promete almacenamiento permanente.

Esto significa que la aplicación no necesita una API de inferencia ni conexión para procesar una foto, pero el primer uso del modelo sí requiere internet. Una distribución estrictamente offline desde el primer arranque tendría que incluir físicamente el runtime y los pesos del modelo en el repositorio.

## Requisitos
- Navegador moderno con WebAssembly/WebGL.
- HTTPS o `localhost` para acceder a la cámara.
- Conexión a internet durante la primera carga del motor y del modelo de IA.
- Memoria disponible para ejecutar MobileNetV2. En teléfonos modestos puede tardar más.

En Android, Chrome suele ofrecer una compatibilidad predecible. La aplicación también puede abrirse desde la URL HTTPS de GitHub Pages.

## Ejecutar en VS Code

Abrí la carpeta del proyecto y en la terminal ejecutá:

```bash
python -m http.server 8000
```

Después visitá `http://localhost:8000`. También podés usar `npx serve .` si Node.js está instalado.

No abras `index.html` con doble clic: los módulos JavaScript y el service worker necesitan un servidor local.

## Publicar en GitHub Pages

1. Creá un repositorio vacío.
2. Copiá el contenido de esta carpeta al repositorio.
3. En la terminal de VS Code ejecutá cada línea por separado:

```bash
git init
git add .
git commit -m "Actualizar LUMINA a v1.1 con IA local y editor avanzado"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/TU-REPOSITORIO.git
git push -u origin main
```

4. En GitHub abrí **Settings → Pages**.
5. Seleccioná **Deploy from a branch**, rama `main`, carpeta `/ (root)` y guardá.
6. Abrí la dirección HTTPS publicada y aceptá el permiso de cámara.

## Probar en el Motorola

1. Abrí la URL de GitHub Pages con Chrome.
2. Activá la cámara o importá una fotografía.
3. Tocá **Analizar fotografía**. La primera vez se descargan el motor y el modelo; el botón informa el estado.
4. En el editor probá las curvas RGB, sombras, altas luces, temperatura, matiz y viñeta.
5. Activá el modo avión y repetí un análisis después de que el primer análisis haya terminado. Esto comprueba si el navegador conservó los recursos en caché.

Si la primera clasificación no carga, revisá la conexión e intentá de nuevo. El análisis clásico sigue disponible incluso cuando la IA no consigue descargarse.

## Limitaciones de cámara

El navegador no garantiza controles manuales de ISO, velocidad de obturación, enfoque óptico o balance de blancos. Esos controles dependen del soporte del navegador y del dispositivo; para acceso completo a Camera2/CameraX sería necesaria una aplicación Android nativa.

La galería guarda dentro del almacenamiento de LUMINA, no directamente en la aplicación Galería de Android. Exportá las fotos importantes fuera de la PWA.

## Tecnologías y referencias

- TensorFlow.js MobileNet: https://github.com/tensorflow/tfjs-models/tree/master/mobilenet
- TensorFlow.js: https://www.tensorflow.org/js

El modelo de MobileNet publicado por TensorFlow.js clasifica imágenes con etiquetas de ImageNet. El runtime de inferencia es TensorFlow.js y el modelo se carga mediante `@tensorflow-models/mobilenet`.
