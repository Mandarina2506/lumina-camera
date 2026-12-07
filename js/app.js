import { CameraController } from "./camera.js";
import { analyzeImage } from "./photo-analysis.js";
import { classifyScene } from "./scene-classifier.js";
import { PhotoEditor } from "./image-editor.js";
import { Gallery } from "./gallery.js";
import { AnalysisHistory } from "./analysis-history.js";

const $=(id)=>document.getElementById(id);
const camera=new CameraController($("camera-video"),$("capture-canvas"));
const editor=new PhotoEditor($("editor-image"));
const gallery=new Gallery($("gallery-grid"),$("gallery-empty"),$("gallery-count"));
const history=new AnalysisHistory($("analysis-history"));
let currentBlob=null,currentUrl=null;

function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2600);}
function showImage(blob){
  currentBlob=blob;
  camera.stop();$("take-photo").disabled=true;
  if(currentUrl)URL.revokeObjectURL(currentUrl);
  currentUrl=URL.createObjectURL(blob);
  $("preview-image").src=currentUrl;$("preview-image").hidden=false;
  $("camera-video").hidden=true;$("camera-placeholder").hidden=true;
  $("camera-status").textContent="FOTOGRAFÍA CARGADA";
  $("analyze-button").disabled=false;$("analyze-button").textContent="Analizar fotografía";
  $("analysis-empty").hidden=false;$("analysis-results").hidden=true;
  editor.load(blob);switchTab("camera");
}
function switchTab(name){
  document.querySelectorAll(".tab").forEach(button=>button.classList.toggle("active",button.dataset.tab===name));
  document.querySelectorAll(".panel").forEach(panel=>panel.classList.toggle("active",panel.id===`${name}-panel`));
}
document.querySelectorAll(".tab").forEach(button=>button.addEventListener("click",()=>switchTab(button.dataset.tab)));

$("start-camera").addEventListener("click",async()=>{
  try{
    await camera.start();currentBlob=null;
    if(currentUrl){URL.revokeObjectURL(currentUrl);currentUrl=null;}
    $("camera-video").hidden=false;$("preview-image").hidden=true;$("camera-placeholder").hidden=true;
    $("take-photo").disabled=false;$("analyze-button").disabled=true;$("analysis-empty").hidden=false;$("analysis-results").hidden=true;
    $("camera-status").textContent="VISTA EN DIRECTO";$("start-camera").textContent="Reiniciar cámara";
    toast("Cámara activada");
  }catch(error){toast(error.message||"No se pudo activar la cámara.");}
});
$("take-photo").addEventListener("click",async()=>{const blob=await camera.capture();if(blob)showImage(blob);});
$("file-input").addEventListener("change",event=>{const file=event.target.files?.[0];if(file){showImage(file);toast("Fotografía importada");event.target.value="";}});

$("analyze-button").addEventListener("click",async()=>{
  if(!currentBlob)return;
  const button=$("analyze-button");button.disabled=true;
  try{
    button.textContent="Midiendo luz y composición…";
    const result=await analyzeImage(currentBlob);
    try{
      result.scene=await classifyScene(currentBlob,status=>{button.textContent=status;});
    }catch(error){
      console.warn("Clasificación IA no disponible:",error);
      result.scene={key:"unavailable",label:"IA no disponible",icon:"◇",className:"Análisis clásico disponible",confidence:0,note:"No se pudo cargar el modelo neuronal. Las métricas de luz, composición y evaluación siguen disponibles. Con conexión, volvé a intentarlo."};
    }
    renderAnalysis(result);history.add(result);
    $("analysis-empty").hidden=true;$("analysis-results").hidden=false;
    toast(result.scene.key==="unavailable"?"Análisis técnico completado; IA no disponible":"Análisis completado en el dispositivo");
  }catch(error){console.error(error);toast("No se pudo analizar esta imagen.");}
  finally{button.disabled=false;button.textContent="Volver a analizar";}
});

function renderAnalysis(result){
  const scene=result.scene||{};
  $("scene-icon").textContent=scene.icon||"◇";
  $("scene-category").textContent=scene.label||"Escena no identificada";
  $("scene-label").textContent=scene.className||"Sin etiqueta de clasificación";
  $("scene-confidence").textContent=scene.confidence?`${Math.round(scene.confidence*100)}%`:"—";
  $("scene-meter").style.width=`${Math.round((scene.confidence||0)*100)}%`;
  $("scene-note").textContent=scene.note||"MobileNetV2 · clasificación local de imágenes";

  $("exposure-score").textContent=result.exposureLabel;
  $("exposure-meter").style.width=`${result.exposureScore}%`;
  $("brightness-value").textContent=`${result.brightness}/255`;
  $("contrast-value").textContent=result.contrastLabel;
  $("saturation-value").textContent=result.saturationLabel;
  $("sharpness-value").textContent=result.sharpnessLabel;

  $("composition-advice").textContent=result.composition.advice;
  $("composition-position").textContent=`${result.composition.x}% / ${result.composition.y}%`;
  $("lighting-advice").textContent=result.lighting.advice;
  $("lighting-clipping").textContent=`${result.lighting.shadows}% / ${result.lighting.highlights}%`;

  const evaluation=result.evaluation;
  $("overall-score").textContent=evaluation.overall;
  $("evaluation-summary").textContent=evaluation.summary;
  const scoreIds={composition:"composition",lighting:"lighting",sharpness:"sharpness",color:"color"};
  Object.entries(scoreIds).forEach(([key,id])=>{
    $(`${id}-score`).textContent=evaluation[key];
    $(`${id}-bar`).style.width=`${evaluation[key]}%`;
  });
  $("recommendation").textContent=result.recommendation;
}

$("editor-import").addEventListener("click",()=>$("file-input").click());
$("save-photo").addEventListener("click",async()=>{
  try{const blob=await editor.exportBlob();await gallery.add(blob);toast("Foto guardada en este dispositivo");}
  catch(error){console.error(error);toast("No se pudo guardar la foto");}
});
$("reset-edit").addEventListener("click",()=>{editor.reset();syncControls();});
const controlIds=["brightness","contrast","saturation","warmth","tint","shadows","highlights","vignette","sharpness"];
controlIds.forEach(id=>{
  $(id).addEventListener("input",()=>{
    const value=Number($(id).value);editor.values[id]=value;
    $(`${id}-output`).textContent=["brightness","contrast","saturation"].includes(id)?`${value}%`:String(value);
    editor.update();
  });
});
function syncControls(){
  controlIds.forEach(id=>{
    $(id).value=editor.values[id];
    $(`${id}-output`).textContent=["brightness","contrast","saturation"].includes(id)?`${editor.values[id]}%`:String(editor.values[id]);
  });
  editor.drawCurve();
}
document.querySelectorAll(".preset").forEach(button=>button.addEventListener("click",()=>{editor.applyPreset(button.dataset.preset);syncControls();}));
$("reset-curve").addEventListener("click",()=>editor.resetCurve());
$("clear-gallery").addEventListener("click",async()=>{
  if(confirm("¿Eliminar todas las fotos guardadas en LUMINA?")){await gallery.clear();toast("Galería vaciada");}
});
$("clear-history").addEventListener("click",()=>{
  if(confirm("¿Borrar el historial de análisis guardado en este navegador?")){history.clear();toast("Historial eliminado");}
});

history.render();gallery.refresh();
if("serviceWorker" in navigator&&location.protocol!=="file:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(error=>console.warn("Service worker no disponible",error)));
}
window.addEventListener("beforeunload",()=>{camera.stop();if(currentUrl)URL.revokeObjectURL(currentUrl);});
