# LUMINA Camera Studio · On-device v1

Primera base funcional de LUMINA. La captura, análisis básico, edición y galería se ejecutan en el navegador del dispositivo. No hay backend, cuentas, API keys ni subida de fotografías.

## Requisitos
- Node.js LTS (solo para levantar el servidor local de desarrollo).
- Navegador moderno. En Android, Chrome suele ofrecer la compatibilidad más predecible.
- Permiso de cámara.
- HTTPS o `localhost` para `getUserMedia`.

## Ejecutar en VS Code
Abrí la carpeta del proyecto en VS Code y, en la terminal:

```bash
npx serve .
```

Abrí la dirección local que indique la terminal. Alternativamente, con Python:

```bash
python -m http.server 8000
```

Después visitá `http://localhost:8000`.

No abras `index.html` haciendo doble clic: los módulos JavaScript y el service worker requieren un servidor local.

## Publicar en GitHub Pages
1. Creá un repositorio vacío en GitHub.
2. Copiá el contenido de esta carpeta al repositorio.
3. En la terminal de VS Code:

```bash
git init
git add .
git commit -m "Crear LUMINA on-device v1"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/TU-REPOSITORIO.git
git push -u origin main
```

4. En GitHub: Settings → Pages → Deploy from a branch → `main` → `/ (root)` → Save.
5. Abrí la URL HTTPS publicada y aceptá el permiso de cámara.

Si PowerShell no acepta comandos encadenados, ejecutá cada línea por separado.

## Funciones incluidas
- Cámara trasera preferida y captura local.
- Importación de imágenes.
- Análisis local de brillo, contraste, saturación y una estimación sencilla de nitidez.
- Recomendaciones basadas en reglas, no en un modelo generativo.
- Editor con brillo, contraste, saturación, temperatura aproximada, enfoque visual y presets.
- Galería local mediante IndexedDB.
- Service worker para almacenar los archivos principales y abrir la app sin conexión después de la primera carga.

## Limitaciones conocidas
- Esta v1 no incorpora todavía un modelo neuronal de clasificación de escenas. El análisis implementado es procesamiento clásico de píxeles y reglas.
- El navegador no garantiza controles manuales de ISO, velocidad de obturación, enfoque óptico o balance de blancos. Esos controles requieren soporte específico del navegador/dispositivo o una app Android nativa con Camera2/CameraX.
- El almacenamiento del navegador puede ser borrado por el sistema o por el usuario. Exportá copias importantes.
- La app importa y guarda fotos dentro del almacenamiento de su propio navegador; no escribe directamente en la galería del sistema.

## Siguiente fase de IA real
Integrar MediaPipe Tasks Vision o un modelo ligero ONNX, alojando los archivos del runtime y del modelo dentro del proyecto para mantener la inferencia offline. Antes de elegir el modelo definitivo, medir memoria, tamaño de descarga y velocidad en el Motorola objetivo.
