import { CameraController } from "./camera.js";
import { analyzeImage } from "./photo-analysis.js";
import { PhotoEditor } from "./image-editor.js";
import { Gallery } from "./gallery.js";

const $ = (id) => document.getElementById(id);
const camera = new CameraController($("camera-video"), $("capture-canvas"));
const editor = new PhotoEditor($("editor-image"));
const gallery = new Gallery($("gallery-grid"), $("gallery-empty"), $("gallery-count"));
let currentBlob = null;
let currentUrl = null;

function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2300)}
function showImage(blob){
  currentBlob=blob;
  if(currentUrl)URL.revokeObjectURL(currentUrl);
  currentUrl=URL.createObjectURL(blob);
  $("preview-image").src=currentUrl;$("preview-image").hidden=false;
  $("camera-video").hidden=true;$("camera-placeholder").hidden=true;
  $("camera-status").textContent="FOTOGRAFÍA CARGADA";
  $("analyze-button").disabled=false;
  editor.load(blob);switchTab("camera");
}
function switchTab(name){
  document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));
  document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("active",p.id===`${name}-panel`));
}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tab)));

$("start-camera").addEventListener("click",async()=>{
  try{await camera.start();$("camera-video").hidden=false;$("preview-image").hidden=true;$("camera-placeholder").hidden=true;$("take-photo").disabled=false;$("camera-status").textContent="VISTA EN DIRECTO";$("start-camera").textContent="Reiniciar cámara";toast("Cámara activada");}
  catch(e){toast(e.message||"No se pudo activar la cámara.");}
});
$("take-photo").addEventListener("click",async()=>{const blob=await camera.capture();if(blob)showImage(blob);});
$("file-input").addEventListener("change",async e=>{const file=e.target.files?.[0];if(file){showImage(file);toast("Fotografía importada");e.target.value="";}});
$("analyze-button").addEventListener("click",async()=>{
  if(!currentBlob)return;
  $("analyze-button").disabled=true;$("analyze-button").textContent="Analizando…";
  try{const result=await analyzeImage(currentBlob);renderAnalysis(result);$("analysis-empty").hidden=true;$("analysis-results").hidden=false;}
  catch(e){toast("No se pudo analizar esta imagen.");}
  finally{$("analyze-button").disabled=false;$("analyze-button").textContent="Volver a analizar";}
});
function renderAnalysis(r){
  $("exposure-score").textContent=r.exposureLabel;$("exposure-meter").style.width=`${r.exposureScore}%`;
  $("brightness-value").textContent=`${r.brightness}/255`;$("contrast-value").textContent=r.contrastLabel;
  $("saturation-value").textContent=r.saturationLabel;$("sharpness-value").textContent=r.sharpnessLabel;
  $("recommendation").textContent=r.recommendation;
}
$("editor-import").addEventListener("click",()=>$("file-input").click());
$("save-photo").addEventListener("click",async()=>{try{const blob=await editor.exportBlob();await gallery.add(blob);toast("Foto guardada en este dispositivo");}catch(e){toast("No se pudo guardar la foto");}});
$("reset-edit").addEventListener("click",()=>editor.reset());
["brightness","contrast","saturation","warmth","sharpness"].forEach(id=>{
  $(id).addEventListener("input",()=>{const v=Number($(id).value);editor.values[id]=v;$(`${id}-output`).textContent=id==="warmth"||id==="sharpness"?v:`${v}%`;editor.update();});
});
document.querySelectorAll(".preset").forEach(b=>b.addEventListener("click",()=>{editor.applyPreset(b.dataset.preset);syncControls();}));
function syncControls(){["brightness","contrast","saturation","warmth","sharpness"].forEach(id=>{$(id).value=editor.values[id];$(id).dispatchEvent(new Event("input"));});}
$("clear-gallery").addEventListener("click",async()=>{if(confirm("¿Eliminar todas las fotos guardadas en LUMINA?")){await gallery.clear();toast("Galería vaciada");}});
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();window.deferredInstall=e;});
gallery.refresh();
if("serviceWorker" in navigator && location.protocol!=="file:"){window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));}
