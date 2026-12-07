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
const controlIds=["brightness","contrast","saturation","warmth","tint","shadows","highlights","vignette","sharpness"];
let currentBlob=null,currentUrl=null;

function toast(message){
  const element=$("toast");
  element.textContent=message;
  element.classList.add("show");
  window.clearTimeout(toast.timer);
  toast.timer=window.setTimeout(()=>element.classList.remove("show"),2600);
}

function switchTab(name){
  if(name!=="camera"&&camera.stream){
    camera.stop();
    $("camera-video").pause();
    $("camera-video").srcObject=null;
    $("camera-video").hidden=true;
    $("take-photo").disabled=true;
    $("start-camera").innerHTML='<span class="button-symbol">◉</span><span>Activar</span>';
    $("camera-status").textContent="CÁMARA EN PAUSA";
  }
  document.querySelectorAll(".main-tabs .tab").forEach(button=>{
    const active=button.dataset.tab===name;
    button.classList.toggle("active",active);
    button.setAttribute("aria-current",active?"page":"false");
  });
  document.querySelectorAll("main > .panel").forEach(panel=>panel.classList.toggle("active",panel.id===`${name}-panel`));
  if(name==="editor")editor.drawCurve();
}

function setAnalysisTab(name){
  document.querySelectorAll(".analysis-tab").forEach(button=>{
    const active=button.dataset.analysisTab===name;
    button.classList.toggle("active",active);
    button.setAttribute("aria-selected",String(active));
  });
  document.querySelectorAll(".analysis-pane").forEach(pane=>{
    const active=pane.dataset.analysisPane===name;
    pane.classList.toggle("active",active);
    pane.hidden=!active;
  });
}

function setEditorTab(name){
  document.querySelectorAll(".editor-tab").forEach(button=>{
    const active=button.dataset.editorTab===name;
    button.classList.toggle("active",active);
    button.setAttribute("aria-selected",String(active));
  });
  document.querySelectorAll(".editor-tab-panel").forEach(pane=>{
    const active=pane.dataset.editorPane===name;
    pane.classList.toggle("active",active);
    pane.hidden=!active;
  });
  if(name==="curves")editor.drawCurve();
}

function showImage(blob){
  if(!blob||!blob.type?.startsWith("image/")){toast("Elegí un archivo de imagen válido.");return;}
  currentBlob=blob;
  camera.stop();
  $("take-photo").disabled=true;
  if(currentUrl)URL.revokeObjectURL(currentUrl);
  currentUrl=URL.createObjectURL(blob);
  $("preview-image").src=currentUrl;
  $("preview-image").hidden=false;
  $("camera-video").hidden=true;
  $("camera-placeholder").hidden=true;
  $("camera-status").textContent="FOTOGRAFÍA CARGADA";
  $("analyze-button").disabled=false;
  $("analyze-button").innerHTML='Analizar fotografía <span>→</span>';
  $("analysis-empty").hidden=false;
  $("analysis-results").hidden=true;
  $("editor-status").textContent="FOTO CARGADA";
  editor.load(blob);
  switchTab("camera");
}

document.querySelectorAll(".main-tabs .tab").forEach(button=>button.addEventListener("click",()=>switchTab(button.dataset.tab)));
document.querySelectorAll(".analysis-tab").forEach(button=>button.addEventListener("click",()=>setAnalysisTab(button.dataset.analysisTab)));
document.querySelectorAll(".editor-tab").forEach(button=>button.addEventListener("click",()=>setEditorTab(button.dataset.editorTab)));

$("start-camera").addEventListener("click",async()=>{
  $("camera-video").hidden=false;
  try{
    await camera.start();
    currentBlob=null;
    if(currentUrl){URL.revokeObjectURL(currentUrl);currentUrl=null;}
    $("camera-video").hidden=false;
    $("preview-image").hidden=true;
    $("camera-placeholder").hidden=true;
    $("take-photo").disabled=false;
    $("analyze-button").disabled=true;
    $("analysis-empty").hidden=false;
    $("analysis-results").hidden=true;
    $("camera-status").textContent="VISTA EN DIRECTO";
    $("start-camera").innerHTML='<span class="button-symbol">◉</span><span>Reiniciar</span>';
    toast("Cámara activada");
  }catch(error){
    $("camera-video").hidden=true;
    toast(error.message||"No se pudo activar la cámara.");
  }
});

$("take-photo").addEventListener("click",async()=>{
  try{
    const blob=await camera.capture();
    if(blob)showImage(blob);else toast("La cámara todavía no está lista.");
  }catch(error){console.error(error);toast("No se pudo capturar la fotografía.");}
});

$("file-input").addEventListener("change",event=>{
  const file=event.target.files?.[0];
  if(file){showImage(file);toast("Fotografía importada");}
  event.target.value="";
});

$("analyze-button").addEventListener("click",async()=>{
  if(!currentBlob)return;
  const button=$("analyze-button");
  button.disabled=true;
  try{
    button.textContent="Midiendo luz y encuadre…";
    const result=await analyzeImage(currentBlob);
    try{
      result.scene=await classifyScene(currentBlob,status=>{button.textContent=status;});
    }catch(error){
      console.warn("Clasificación IA no disponible:",error);
      result.scene={key:"unavailable",label:"IA no disponible",icon:"◇",className:"Análisis técnico disponible",confidence:0,note:"No se pudo cargar el modelo neuronal. Las métricas de luz, composición y evaluación siguen disponibles. Con conexión, podés volver a intentarlo.",alternatives:[]};
    }
    renderAnalysis(result);
    history.add(result);
    $("analysis-empty").hidden=true;
    $("analysis-results").hidden=false;
    setAnalysisTab("scene");
    toast(result.scene.key==="unavailable"?"Análisis técnico completado; IA no disponible":"Análisis completado en el dispositivo");
  }catch(error){
    console.error(error);
    toast(error.message||"No se pudo analizar esta imagen.");
  }finally{
    button.disabled=false;
    button.innerHTML='Volver a analizar <span>↻</span>';
  }
});

function renderAlternatives(predictions=[]){
  const container=$("scene-alternatives");
  container.replaceChildren();
  const entries=predictions.slice(0,4);
  if(!entries.length){
    const empty=document.createElement("span");
    empty.className="muted";
    empty.textContent="El modelo no devolvió etiquetas alternativas.";
    container.append(empty);
    return;
  }
  entries.forEach(item=>{
    const chip=document.createElement("span");
    chip.className="scene-chip";
    const label=document.createElement("span");
    label.textContent=item.className||"Elemento";
    const confidence=document.createElement("b");
    confidence.textContent=`${Math.round((item.probability||0)*100)}%`;
    chip.append(label,confidence);
    container.append(chip);
  });
}

function renderAnalysis(result){
  const scene=result.scene||{};
  $("scene-icon").textContent=scene.icon||"◇";
  $("scene-category").textContent=scene.label||"Escena no identificada";
  $("scene-label").textContent=scene.className||"Sin etiqueta de clasificación";
  $("scene-confidence").textContent=scene.confidence?`${Math.round(scene.confidence*100)}%`:"—";
  $("scene-meter").style.width=`${Math.round((scene.confidence||0)*100)}%`;
  $("scene-note").textContent=scene.note||"MobileNetV2 · clasificación local de imágenes";
  $("scene-learning").textContent=scene.key==="unavailable"
    ?"El análisis técnico funciona aunque no se haya podido descargar el modelo. Para usar el reconocimiento neuronal, conectate y repetí el análisis."
    :"El modelo propone etiquetas a partir de patrones aprendidos. Puede reconocer objetos o texturas sin comprender toda la escena; tomá el resultado como una pista, no como una descripción definitiva.";
  renderAlternatives(scene.alternatives||[]);

  $("composition-score").textContent=`${result.composition.score}/100`;
  $("composition-advice").textContent=result.composition.advice;
  $("composition-position").textContent=`${result.composition.x}% / ${result.composition.y}%`;
  $("symmetry-value").textContent=result.composition.symmetry.label;
  $("horizon-value").textContent=result.composition.horizon.detected
    ?`Aprox. ${result.composition.horizon.y}% · ${result.composition.horizon.confidence}%`
    :"No claro";
  $("lines-value").textContent=result.composition.lines.direction;
  $("composition-learning").textContent=result.composition.learning;

  $("exposure-score").textContent=result.exposureLabel;
  $("exposure-meter").style.width=`${result.exposureScore}%`;
  $("brightness-value").textContent=`${result.brightness}/255`;
  $("contrast-value").textContent=result.contrastLabel;
  $("saturation-value").textContent=result.saturationLabel;
  $("shadow-value").textContent=`${result.lighting.shadows}%`;
  $("highlight-value").textContent=`${result.lighting.highlights}%`;
  $("color-cast-value").textContent=result.lighting.colorCast;
  $("uneven-light-value").textContent=result.lighting.unevenLighting?"Posible":"Baja";
  $("lighting-advice").textContent=result.lighting.advice;
  $("backlight-advice").textContent=result.lighting.backlightAdvice;
  $("light-learning").textContent=`${result.lighting.unevenAdvice} ${result.lighting.learning}`;

  const evaluation=result.evaluation;
  $("overall-score").textContent=evaluation.overall;
  $("evaluation-summary").textContent=evaluation.summary;
  $("composition-rating").textContent=evaluation.composition;
  $("lighting-score").textContent=evaluation.lighting;
  $("sharpness-score").textContent=evaluation.sharpness;
  $("color-score").textContent=evaluation.color;
  const scoreIds={composition:"composition",lighting:"lighting",sharpness:"sharpness",color:"color"};
  Object.entries(scoreIds).forEach(([key,id])=>{$(`${id}-bar`).style.width=`${evaluation[key]}%`;});
  $("recommendation").textContent=result.recommendation;
  $("learning-title").textContent=result.learningTitle;
  $("learning-text").textContent=result.learningText;
}

$("editor-import").addEventListener("click",()=>$("file-input").click());
$("save-photo").addEventListener("click",async()=>{
  try{
    const blob=await editor.exportBlob();
    await gallery.add(blob);
    toast("Foto guardada en este dispositivo");
    switchTab("gallery");
  }catch(error){console.error(error);toast(error.message||"No se pudo guardar la foto");}
});
$("reset-edit").addEventListener("click",()=>{editor.reset();syncControls();toast("Ajustes restablecidos");});

controlIds.forEach(id=>{
  $(id).addEventListener("input",()=>{
    const value=Number($(id).value);
    editor.values[id]=value;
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

document.querySelectorAll(".preset").forEach(button=>button.addEventListener("click",()=>{
  editor.applyPreset(button.dataset.preset);
  syncControls();
  toast(`Look ${button.dataset.preset} aplicado`);
}));
$("reset-curve").addEventListener("click",()=>{editor.resetCurve();toast("Curva restablecida");});
$("curve-channel").addEventListener("change",()=>editor.drawCurve());

$("clear-gallery").addEventListener("click",async()=>{
  if(confirm("¿Eliminar todas las fotos guardadas en LUMINA?")){await gallery.clear();toast("Galería vaciada");}
});
$("clear-history").addEventListener("click",()=>{
  if(confirm("¿Borrar el historial de análisis guardado en este navegador?")){history.clear();toast("Historial eliminado");}
});

history.render();
gallery.refresh().catch(error=>{console.error(error);toast("No se pudo abrir la galería local.");});
if("serviceWorker" in navigator&&location.protocol!=="file:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(error=>console.warn("Service worker no disponible",error)));
}
window.addEventListener("beforeunload",()=>{camera.stop();if(currentUrl)URL.revokeObjectURL(currentUrl);});
