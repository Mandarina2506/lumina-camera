import { CameraController, getCenteredCrop, PHOTO_QUALITY_PRESETS } from "./camera.js";
import { analyzePortrait, renderPortraitBokeh, getLargestFaceFocus, releasePortraitAnalysis, detectFacesFromSource } from "./portrait-studio.js";
import { analyzeImage } from "./photo-analysis.js";
import { classifyScene } from "./scene-classifier.js";
import { PhotoEditor } from "./image-editor.js";
import { Gallery } from "./gallery.js";
import { AnalysisHistory } from "./analysis-history.js";
import { detectObjects, detectObjectsFromSource } from "./object-detection.js";
import { getFilterRecommendations, getPhotographerRecipe } from "./ai-photography.js";
import { mergeComputationalFrames } from "./computational-photo.js";

const $=(id)=>document.getElementById(id);
const captureCamera=new CameraController($("capture-only-video"),$("capture-only-canvas"));
const editor=new PhotoEditor($("editor-image"));
const gallery=new Gallery($("gallery-grid"),$("gallery-empty"),$("gallery-count"));
const history=new AnalysisHistory($("analysis-history"));
const controlIds=["brightness","contrast","saturation","warmth","tint","shadows","highlights","vignette","sharpness"];
let currentBlob=null;
const PHOTOGRAPHER_PREFS_KEY="lumina-photographer-settings-v1";
const DEFAULT_PHOTOGRAPHER_PREFS={profile:"portrait",framing:"balanced",look:"auto"};
const CAPTURE_QUALITY_KEY="lumina-capture-quality-v1";
const CAPTURE_MODE_KEY="lumina-capture-mode-v1";
let photographerPrefs=loadPhotographerPreferences();
let captureQuality=loadCaptureQuality();
let captureMode=loadCaptureMode();
let portraitAnalysis=null,portraitAnalysisBlob=null;
let captureBlob=null,capturePreviewUrl=null,captureAspect="4:3",captureOriginalRatio=4/3,captureSaved=false,guidanceTimer=null;
let aiComposeEnabled=false,aiComposeTimer=null,aiComposeBusy=false,liveDetections=[],selectedLiveDetection=null,currentLiveDetection=null,composeFocalPoint=null,autoFrameEnabled=false,holdTimer=null,holdPoint=null;
let faceTrackingEnabled=false,faceTrackingTimer=null,faceTrackingBusy=false,liveFaces=[],selectedFaceCenter=null,currentTrackedFace=null,zoomControlMode="digital";
const captureAspectCSS={original:"4 / 3","4:3":"4 / 3","16:9":"16 / 9","1:1":"1 / 1","3:2":"3 / 2","9:16":"9 / 16"};
const guidanceCanvas=document.createElement("canvas");
guidanceCanvas.width=48;guidanceCanvas.height=36;

function toast(message){
  const element=$("toast");
  element.textContent=message;
  element.classList.add("show");
  window.clearTimeout(toast.timer);
  toast.timer=window.setTimeout(()=>element.classList.remove("show"),2600);
}

function loadPhotographerPreferences(){
  try{
    const saved=JSON.parse(localStorage.getItem(PHOTOGRAPHER_PREFS_KEY)||"{}");
    return {...DEFAULT_PHOTOGRAPHER_PREFS,...saved};
  }catch{return {...DEFAULT_PHOTOGRAPHER_PREFS};}
}

function loadCaptureQuality(){
  try{
    const saved=localStorage.getItem(CAPTURE_QUALITY_KEY);
    return ["economy","standard","high","maximum"].includes(saved)?saved:"high";
  }catch{return "high";}
}

function loadCaptureMode(){
  try{
    const saved=localStorage.getItem(CAPTURE_MODE_KEY);
    return ["photo","hdr","night"].includes(saved)?saved:"photo";
  }catch{return "photo";}
}

function updateCaptureQualityNote(info=null){
  const note=$("capture-quality-note");
  const selected=$("capture-quality").selectedOptions[0]?.textContent||"Calidad seleccionada";
  if(!info?.width||!info?.height){
    note.textContent=`${selected} · la resolución efectiva se confirma al abrir la cámara.`;
    return;
  }
  const source=info.stillAvailable?"foto fija del sensor":"fotograma de cámara";
  note.textContent=`Disponible: ${info.width} × ${info.height} px · ${source}. El navegador puede limitar la resolución.`;
}

function releaseCurrentPortraitAnalysis(){
  if(portraitAnalysis)releasePortraitAnalysis(portraitAnalysis);
  portraitAnalysis=null;
  portraitAnalysisBlob=null;
}

async function ensurePortraitAnalysis(blob,onStatus=()=>{}){
  if(portraitAnalysis&&portraitAnalysisBlob===blob)return portraitAnalysis;
  releaseCurrentPortraitAnalysis();
  portraitAnalysis=await analyzePortrait(blob,onStatus);
  portraitAnalysisBlob=blob;
  return portraitAnalysis;
}


function populatePhotographerControls(profileKey, framingKey, lookKey){
  const framing=$("photographer-framing");
  if(framing){
    const choices=profileKey==="landscape"
      ?[{value:"balanced",label:"Equilibrada"},{value:"wide",label:"Paisaje amplio"},{value:"detail",label:"Detalle"}]
      :[{value:"balanced",label:"Equilibrada"},{value:"close",label:"Retrato cercano"},{value:"environmental",label:"Retrato ambiental"}];
    framing.replaceChildren(...choices.map(choice=>{const option=document.createElement("option");option.value=choice.value;option.textContent=choice.label;return option;}));
    framing.value=choices.some(choice=>choice.value===framingKey)?framingKey:"balanced";
  }
  if($("photographer-look"))$("photographer-look").value=lookKey||"auto";
  document.querySelectorAll("[data-profile-option]").forEach(button=>{
    const active=button.dataset.profileOption===profileKey;
    button.classList.toggle("active",active);
    button.setAttribute("aria-pressed",String(active));
  });
  renderPhotographerRecipePreview();
}

function getCurrentPhotographerPreferences(){
  const activeProfile=document.querySelector("[data-profile-option].active")?.dataset.profileOption||photographerPrefs.profile||"portrait";
  return {profile:activeProfile,framing:$("photographer-framing")?.value||"balanced",look:$("photographer-look")?.value||"auto"};
}

function renderPhotographerRecipePreview(){
  const prefs=getCurrentPhotographerPreferences();
  const recipe=getPhotographerRecipe(prefs.profile,prefs.framing,prefs.look);
  $("photographer-recipe-title").textContent=recipe.profile.label;
  $("photographer-recipe-description").textContent=recipe.summary;
  $("photographer-gear-note").textContent=recipe.gearNote;
  $("photographer-advice").textContent=recipe.advice;
}

function savePhotographerPreferences(showToast=true){
  photographerPrefs=getCurrentPhotographerPreferences();
  try{localStorage.setItem(PHOTOGRAPHER_PREFS_KEY,JSON.stringify(photographerPrefs));if(showToast)toast("Preferencia de fotógrafo guardada en este dispositivo.");}
  catch(error){console.warn("No se pudo guardar la preferencia local",error);if(showToast)toast("No se pudo guardar la preferencia en este navegador.");}
  return photographerPrefs;
}

async function sharePhotoBlob(blob, filename="lumina-photo.jpg"){
  if(!blob){toast("No hay una fotografía para compartir.");return;}
  const file=new File([blob],filename,{type:blob.type||"image/jpeg",lastModified:Date.now()});
  try{
    if(navigator.share && (!navigator.canShare || navigator.canShare({files:[file]}))){
      await navigator.share({files:[file],title:"Fotografía de LUMINA",text:"Fotografía procesada localmente con LUMINA."});
      toast("Fotografía enviada al menú de compartir.");
      return;
    }
  }catch(error){
    if(error?.name==="AbortError")return;
    console.warn("Compartir nativo no disponible",error);
  }
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");link.href=url;link.download=filename;link.hidden=true;
  document.body.append(link);link.click();link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1500);
  toast("Este navegador no permite compartir archivos directamente. Se descargó la fotografía.");
}

function stopCaptureOnlyCamera(){
  stopAiComposition();
  stopFaceTracking();
  if(guidanceTimer){window.clearInterval(guidanceTimer);guidanceTimer=null;}
  $("device-controls").open=false;
  $("camera-settings-toggle").setAttribute("aria-expanded","false");
  if(captureCamera.stream)captureCamera.stop();
  $("capture-only-video").pause();
  $("capture-only-video").srcObject=null;
  $("capture-only-video").hidden=true;
  $("capture-only-shutter").disabled=true;
  if(!captureBlob){
    $("capture-only-placeholder").hidden=false;
    $("capture-only-status").textContent="CÁMARA EN PAUSA";
  }
}

function switchTab(name){
  if(name!=="capture")stopCaptureOnlyCamera();
  document.querySelectorAll(".camera-toolbar [data-tab]").forEach(button=>{
    const active=button.dataset.tab===name;
    button.classList.toggle("active",active);
    if(active)button.setAttribute("aria-current","page");
    else button.removeAttribute("aria-current");
  });
  document.querySelectorAll("main > .panel").forEach(panel=>panel.classList.toggle("active",panel.id===`${name}-panel`));
  document.body.classList.toggle("camera-active",name==="capture");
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

function showImage(blob,wasCaptured=false){
  if(!blob||!blob.type?.startsWith("image/")){toast("Elegí un archivo de imagen válido.");return;}
  releaseCurrentPortraitAnalysis();
  $("portrait-detection-status").textContent="Todavía no se analizó esta fotografía.";
  $("portrait-face-count").textContent="—";
  $("portrait-blur-amount").disabled=true;
  $("portrait-apply-blur").disabled=true;
  stopCaptureOnlyCamera();
  currentBlob=blob;
  captureBlob=blob;
  captureSaved=false;
  if(capturePreviewUrl)URL.revokeObjectURL(capturePreviewUrl);
  capturePreviewUrl=URL.createObjectURL(blob);
  $("capture-only-preview").src=capturePreviewUrl;
  $("capture-only-preview").hidden=false;
  $("capture-only-video").hidden=true;
  $("capture-only-placeholder").hidden=true;
  $("capture-only-viewfinder").classList.add("is-reviewing");
  $("capture-only-status").textContent="FOTOGRAFÍA LISTA";
  $("capture-only-shutter").disabled=true;
  $("capture-live-controls").hidden=true;
  $("capture-result-controls").hidden=false;
  $("capture-only-save").disabled=false;
  $("capture-only-save").textContent="Guardar";
  $("analyze-button").disabled=false;
  $("open-analysis").disabled=false;
  $("analysis-empty").hidden=false;
  $("analysis-results").hidden=true;
  $("subjects-preview").hidden=true;
  $("subjects-preview").width=0;
  $("subjects-preview").height=0;
  $("subjects-list").replaceChildren();
  $("subjects-status").textContent="Todavía no se ejecutó la detección.";
  $("detect-subjects-button").disabled=false;
  $("analysis-sheet").hidden=true;
  document.body.classList.remove("sheet-open");
  $("capture-ratio-description").textContent=wasCaptured?`Calidad ${captureCamera.lastCaptureInfo?.label||"seleccionada"} · ${captureAspect}`:`Fotografía importada · ${blob.type.replace("image/","").toUpperCase()}`;
  if(!wasCaptured)$("camera-live-info").querySelector("p").textContent="Fotografía cargada · disponible para análisis, edición y retrato.";
  editor.load(blob);
  $("share-edited-photo").disabled=false;
  updateCaptureRatioUI();
  switchTab("capture");
}

function updateCaptureRatioUI(){
  const ratioButtons=[...document.querySelectorAll(".ratio-option")];
  ratioButtons.forEach(button=>{
    const active=button.dataset.ratio===captureAspect;
    button.classList.toggle("active",active);
    button.setAttribute("aria-pressed",String(active));
    button.disabled=Boolean(captureBlob);
  });
  let css=captureAspectCSS[captureAspect]||"4 / 3";
  if(captureAspect==="original")css=String(captureOriginalRatio);
  const viewfinder=$("capture-only-viewfinder");
  viewfinder.style.setProperty("--capture-aspect",css);
  viewfinder.style.aspectRatio=css;
  const ratio=captureAspect==="original"
    ?captureOriginalRatio
    :({"4:3":4/3,"16:9":16/9,"1:1":1,"3:2":3/2,"9:16":9/16}[captureAspect]||4/3);
  const stageWidth=$("capture-only-viewfinder").parentElement.clientWidth||600;
  const maxHeight=Math.min(window.innerHeight*(window.innerWidth<=600?.57:.66),window.innerWidth<=600?540:650);
  const width=Math.min(stageWidth,maxHeight*ratio);
  viewfinder.style.width=`${width}px`;
  viewfinder.style.height=`${width/ratio}px`;
  $("capture-ratio-description").textContent=captureAspect==="original"?"Sin recorte · formato original":`Recorte centrado · ${captureAspect}`;
  $("active-ratio-label").textContent=captureAspect==="original"?"Original":captureAspect;
}

function configureRangeControl(name,capability,settings,fallbackStep){
  if(!capability||typeof capability!=="object"||!Number.isFinite(capability.min)||!Number.isFinite(capability.max))return;
  const wrap=$(name+"-wrap"),input=$(name),output=$(name+"-output");
  input.min=String(capability.min);
  input.max=String(capability.max);
  input.step=String(Number.isFinite(capability.step)&&capability.step>0?capability.step:fallbackStep);
  const value=Number.isFinite(settings[name==="capture-zoom"?"zoom":"exposureCompensation"])
    ?settings[name==="capture-zoom"?"zoom":"exposureCompensation"]
    :(capability.min+capability.max)/2;
  input.value=String(Math.min(capability.max,Math.max(capability.min,value)));
  output.textContent=name==="capture-zoom"?`${Number(input.value).toFixed(1)}×`:`${Number(input.value)>0?"+":""}${Number(input.value).toFixed(1)} EV`;
  wrap.hidden=false;
}

function configureCaptureZoomControl(caps,settings){
  const input=$("capture-zoom"),wrap=$("capture-zoom-wrap"),label=wrap.querySelector("label"),note=$("capture-zoom-note");
  if(caps.zoom&&Number.isFinite(caps.zoom.min)&&Number.isFinite(caps.zoom.max)){
    zoomControlMode="hardware";
    configureRangeControl("capture-zoom",caps.zoom,settings,0.1);
    input.dataset.mode="hardware";
    label.textContent="Zoom del dispositivo";
    note.textContent="Usa el control de zoom que expone la cámara. No todas las lentes están disponibles para el navegador.";
  }else{
    zoomControlMode="digital";
    wrap.hidden=false;
    input.min="1";input.max="3";input.step="0.1";
    input.value=String(Math.max(1,Math.min(3,captureCamera.softwareZoom||1)));
    input.dataset.mode="digital";
    input.disabled=false;
    label.textContent="Zoom digital";
    note.textContent="Recorta la imagen hasta 3×. Cuanto más acerques, menos detalle conservarás.";
    $("capture-zoom-output").textContent=`${Number(input.value).toFixed(1)}×`;
  }
}

function updateCaptureModeUI(){
  document.querySelectorAll("[data-capture-mode]").forEach(button=>{
    const active=button.dataset.captureMode===captureMode;
    button.classList.toggle("active",active);
    button.setAttribute("aria-pressed",String(active));
  });
  const modeLabel=captureMode==="hdr"?"HDR":captureMode==="night"?"NOCHE":"FOTO";
  const current=document.querySelector(".camera-mode-rail .mode-current");
  if(current)current.textContent=modeLabel;
  const hint=document.querySelector(".camera-mode-rail .mode-ai-hint");
  if(hint)hint.textContent=captureMode==="hdr"?"Exposición múltiple":captureMode==="night"?"Ráfaga · mantené quieto":"IA opcional ✧";
}

function configureCaptureModes(){
  const range=captureCamera.getExposureCompensationRange();
  const exposureStep=range&&Number.isFinite(range.step)&&range.step>0?range.step:0.1;
  const availableExposureSteps=range?Math.floor((range.max-range.min)/exposureStep)+1:0;
  const hdrAvailable=Boolean(range&&range.max-range.min>=0.8&&availableExposureSteps>=3);
  const hdrButton=$("hdr-mode-toggle");
  hdrButton.disabled=!hdrAvailable;
  hdrButton.title=hdrAvailable
    ?"Combina tres exposiciones distintas; depende del control de exposición de la cámara."
    :"HDR no disponible: el navegador no expone un rango suficiente de compensación de exposición.";
  if(!hdrAvailable&&captureMode==="hdr"){
    captureMode="photo";
    try{localStorage.setItem(CAPTURE_MODE_KEY,captureMode);}catch{}
  }
  $("capture-mode-note").textContent=hdrAvailable
    ?"HDR combina tres exposiciones y requiere control de exposición compatible. Noche combina cuatro tomas; mantené el teléfono quieto."
    :"HDR requiere compensación de exposición que este navegador no está exponiendo. Noche combina cuatro tomas para reducir ruido; mantené el teléfono quieto.";
  updateCaptureModeUI();
}

function configureCaptureDeviceControls(){
  const caps=captureCamera.getCapabilities(),settings=captureCamera.getSettings();
  updateCaptureQualityNote(captureCamera.getCaptureInfo());
  configureCaptureZoomControl(caps,settings);
  $("capture-exposure-wrap").hidden=true;
  $("capture-focus-wrap").hidden=true;
  configureRangeControl("capture-exposure",caps.exposureCompensation,settings,0.1);
  if(Array.isArray(caps.focusMode)&&caps.focusMode.length){
    const select=$("capture-focus");select.replaceChildren();
    caps.focusMode.forEach(mode=>{
      const option=document.createElement("option");option.value=mode;
      option.textContent=({continuous:"Continuo","single-shot":"Puntual",manual:"Manual"})[mode]||mode;
      select.append(option);
    });
    if(settings.focusMode&&caps.focusMode.includes(settings.focusMode))select.value=settings.focusMode;
    $("capture-focus-wrap").hidden=false;
  }
  const anyManual=! ["capture-exposure-wrap","capture-focus-wrap"].every(id=>$(id).hidden);
  $("device-controls-note").textContent=anyManual
    ?"El zoom digital está disponible como alternativa; exposición y enfoque nativos dependen del teléfono y navegador."
    :"El zoom digital está disponible hasta 3×. Los controles manuales de exposición y enfoque nativos no están expuestos por este navegador.";
  configureCaptureModes();
}

function startLiveGuidance(){
  if(guidanceTimer)window.clearInterval(guidanceTimer);
  guidanceTimer=window.setInterval(()=>{
    const video=$("capture-only-video");
    if(!captureCamera.stream||video.readyState<2)return;
    try{
      const context=guidanceCanvas.getContext("2d",{willReadFrequently:true});
      context.drawImage(video,0,0,guidanceCanvas.width,guidanceCanvas.height);
      const pixels=context.getImageData(0,0,guidanceCanvas.width,guidanceCanvas.height).data;
      let total=0,dark=0,bright=0;
      const count=pixels.length/4;
      for(let i=0;i<pixels.length;i+=4){
        const y=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
        total+=y;if(y<35)dark++;if(y>238)bright++;
      }
      const average=total/count,darkRatio=dark/count,brightRatio=bright/count;
      let message="La lectura de luz parece equilibrada. Mantené el teléfono estable y verificá el foco.";
      if(average<72||darkRatio>.42)message="La escena parece oscura. Buscá una fuente de luz o probá cambiar el ángulo.";
      else if(average>195||brightRatio>.2)message="Hay zonas muy luminosas. Evitá apuntar directamente a la fuente de luz y revisá las altas luces.";
      else if(darkRatio>.28&&brightRatio>.1)message="Hay una diferencia marcada entre sombras y luces. Probá cambiar ligeramente el ángulo.";
      $("camera-live-info").querySelector("p").textContent=message;
    }catch(error){
      console.debug("Lectura de luz en directo no disponible:",error);
    }
  },1300);
}

function mapDetectionToView(item){
  const video=$("capture-only-video"),view=$("capture-only-viewfinder");
  const [x,y,w,h]=item.normalized;
  const sourceAspect=(video.videoWidth||1)/(video.videoHeight||1);
  const viewAspect=(view.clientWidth||1)/(view.clientHeight||1);
  let left=x,top=y,width=w,height=h;
  if(sourceAspect>viewAspect){
    const visibleWidth=viewAspect/sourceAspect;
    const cropLeft=(1-visibleWidth)/2;
    left=(x-cropLeft)/visibleWidth;width=w/visibleWidth;
  }else if(sourceAspect<viewAspect){
    const visibleHeight=sourceAspect/viewAspect;
    const cropTop=(1-visibleHeight)/2;
    top=(y-cropTop)/visibleHeight;height=h/visibleHeight;
  }
  const zoomState=captureCamera.getZoomState();
  if(zoomState.mode==="digital"&&zoomState.value>1){
    left=.5+(left-.5)*zoomState.value;
    top=.5+(top-.5)*zoomState.value;
    width*=zoomState.value;height*=zoomState.value;
  }
  return {left:Math.max(0,Math.min(1,left)),top:Math.max(0,Math.min(1,top)),width:Math.max(0,Math.min(1,width)),height:Math.max(0,Math.min(1,height))};
}

function paintLiveComposition(item){
  const overlay=$("ai-compose-overlay"),box=$("ai-compose-box"),target=$("ai-compose-target");
  if(!item){box.hidden=true;target.hidden=true;composeFocalPoint=null;return;}
  const viewBox=mapDetectionToView(item);
  box.hidden=false;target.hidden=false;
  box.style.left=`${viewBox.left*100}%`;box.style.top=`${viewBox.top*100}%`;
  box.style.width=`${viewBox.width*100}%`;box.style.height=`${viewBox.height*100}%`;
  const centerX=viewBox.left+viewBox.width/2,centerY=viewBox.top+viewBox.height/2;
  target.style.left=`${centerX*100}%`;target.style.top=`${centerY*100}%`;
  const selected=Boolean(selectedLiveDetection&&selectedLiveDetection===item);
  $("ai-compose-label").textContent=`${selected?"Sujeto fijado":"Sujeto detectado"} · ${item.class}`;
  const advice=item.class==="person"
    ?"Dejá aire hacia la mirada y ubicá los ojos cerca del tercio superior."
    :"Probá ubicar el centro del sujeto cerca de una intersección de tercios.";
  $("ai-compose-tip").textContent=advice;
  composeFocalPoint={x:item.normalized[0]+item.normalized[2]/2,y:item.normalized[1]+item.normalized[3]/2};
  $("ai-live-state").textContent=selected?`Sujeto seleccionado: ${item.class}`:`Sujeto localizado: ${item.class}`;
}

async function runLiveComposition(){
  if(!aiComposeEnabled||aiComposeBusy||!captureCamera.stream)return;
  const video=$("capture-only-video");
  if(video.readyState<2||!video.videoWidth)return;
  aiComposeBusy=true;
  try{
    const result=await detectObjectsFromSource(video,{maxDimension:360,maxItems:8,scoreThreshold:.34},status=>{
      $("ai-compose-label").textContent=status;
    });
    if(!aiComposeEnabled)return;
    liveDetections=result.items;
    let chosen=null;
    if(selectedLiveDetection){
      const previousCenter=selectedLiveDetection.normalized;
      const px=previousCenter[0]+previousCenter[2]/2,py=previousCenter[1]+previousCenter[3]/2;
      chosen=liveDetections.filter(item=>item.class===selectedLiveDetection.class).sort((a,b)=>{
        const da=Math.hypot(a.normalized[0]+a.normalized[2]/2-px,a.normalized[1]+a.normalized[3]/2-py);
        const db=Math.hypot(b.normalized[0]+b.normalized[2]/2-px,b.normalized[1]+b.normalized[3]/2-py);
        return da-db;
      })[0]||null;
      if(chosen)selectedLiveDetection=chosen;
      else selectedLiveDetection=null;
    }
    if(!chosen)chosen=liveDetections.slice().sort((a,b)=>(b.normalized[2]*b.normalized[3]*b.score)-(a.normalized[2]*a.normalized[3]*a.score))[0]||null;
    currentLiveDetection=chosen;
    if(chosen){
      paintLiveComposition(chosen);
    }else{
      paintLiveComposition(null);
      $("ai-compose-label").textContent="No se detecta un sujeto claro";
      $("ai-compose-tip").textContent="Probá acercarte o simplificar el fondo. La guía se actualiza cada pocos instantes.";
      $("ai-live-state").textContent="Buscando un sujeto…";
    }
  }catch(error){
    console.warn("Guía de composición IA no disponible:",error);
    $("ai-compose-label").textContent="No se pudo iniciar el modelo";
    $("ai-compose-tip").textContent="Comprobá la conexión inicial y volvé a activar la guía.";
    $("ai-live-state").textContent="Modelo no disponible";
    stopAiComposition();
    toast(error.message||"No se pudo iniciar la guía IA.");
  }finally{
    aiComposeBusy=false;
    if(aiComposeEnabled){
      window.clearTimeout(aiComposeTimer);
      aiComposeTimer=window.setTimeout(runLiveComposition,1700);
    }
  }
}

function stopAiComposition(){
  aiComposeEnabled=false;
  if(aiComposeTimer){window.clearTimeout(aiComposeTimer);aiComposeTimer=null;}
  if(holdTimer){window.clearTimeout(holdTimer);holdTimer=null;}
  $("ai-compose-toggle").setAttribute("aria-pressed","false");
  $("ai-compose-toggle").classList.remove("active");
  $("ai-compose-toggle").querySelector("span:last-child").textContent="Guía IA";
  $("ai-compose-overlay").hidden=true;
  $("ai-live-tools").hidden=true;
  $("ai-compose-box").hidden=true;
  $("ai-compose-target").hidden=true;
  $("auto-frame-toggle").setAttribute("aria-pressed","false");
  $("auto-frame-toggle").textContent="Autoencuadre: OFF";
  autoFrameEnabled=false;
  liveDetections=[];
  selectedLiveDetection=null;
  currentLiveDetection=null;
  composeFocalPoint=null;
}

async function startAiComposition(){
  if(!captureCamera.stream){toast("Primero activá la cámara.");return;}
  if(faceTrackingEnabled)stopFaceTracking();
  if(aiComposeEnabled){stopAiComposition();toast("Guía de composición desactivada");return;}
  aiComposeEnabled=true;
  $("ai-compose-toggle").setAttribute("aria-pressed","true");
  $("ai-compose-toggle").classList.add("active");
  $("ai-compose-toggle").querySelector("span:last-child").textContent="IA activa";
  $("ai-compose-overlay").hidden=false;
  $("ai-live-tools").hidden=false;
  $("ai-compose-label").textContent="Preparando la guía inteligente…";
  $("ai-compose-tip").textContent="El modelo se descarga la primera vez y después analiza el vídeo en el teléfono.";
  $("ai-live-state").textContent="Cargando modelo local…";
  runLiveComposition();
}

function stopFaceTracking(){
  faceTrackingEnabled=false;
  faceTrackingBusy=false;
  if(faceTrackingTimer){window.clearTimeout(faceTrackingTimer);faceTrackingTimer=null;}
  $("face-track-toggle").setAttribute("aria-pressed","false");
  $("face-track-toggle").classList.remove("active");
  $("face-tracking-overlay").hidden=true;
  liveFaces=[];selectedFaceCenter=null;currentTrackedFace=null;
  if(!aiComposeEnabled)composeFocalPoint=null;
}

function paintTrackedFace(face){
  const box=$("face-tracking-box"),target=$("face-tracking-target");
  if(!face){box.hidden=true;target.hidden=true;return;}
  const mapped=mapDetectionToView({normalized:face.normalized});
  box.hidden=false;target.hidden=false;
  box.style.left=`${mapped.left*100}%`;box.style.top=`${mapped.top*100}%`;
  box.style.width=`${mapped.width*100}%`;box.style.height=`${mapped.height*100}%`;
  target.style.left=`${(mapped.left+mapped.width/2)*100}%`;
  target.style.top=`${(mapped.top+mapped.height/2)*100}%`;
  composeFocalPoint=face.center;
  $("face-tracking-label").textContent=selectedFaceCenter?"Rostro seleccionado":"Rostro seguido";
  $("face-tracking-tip").textContent=`${Math.round((face.score||0)*100)}% de confianza · tocá otro rostro para cambiar el seguimiento.`;
}

async function runFaceTracking(){
  if(!faceTrackingEnabled||faceTrackingBusy||!captureCamera.stream)return;
  const video=$("capture-only-video");
  if(video.readyState<2||!video.videoWidth)return;
  faceTrackingBusy=true;
  try{
    const result=await detectFacesFromSource(video,status=>$("face-tracking-label").textContent=status);
    if(!faceTrackingEnabled)return;
    liveFaces=result.faces;
    let chosen=null;
    if(selectedFaceCenter&&liveFaces.length){
      chosen=liveFaces.slice().sort((a,b)=>
        Math.hypot(a.center.x-selectedFaceCenter.x,a.center.y-selectedFaceCenter.y)-
        Math.hypot(b.center.x-selectedFaceCenter.x,b.center.y-selectedFaceCenter.y)
      )[0];
      const distance=Math.hypot(chosen.center.x-selectedFaceCenter.x,chosen.center.y-selectedFaceCenter.y);
      if(distance>.22){chosen=null;selectedFaceCenter=null;}
    }
    if(!chosen)chosen=liveFaces.slice().sort((a,b)=>(b.area*(b.score||.5))-(a.area*(a.score||.5)))[0]||null;
    currentTrackedFace=chosen;
    if(chosen){
      if(selectedFaceCenter)selectedFaceCenter={...chosen.center};
      paintTrackedFace(chosen);
      $("camera-live-info").querySelector("p").textContent=`Seguimiento facial activo · ${liveFaces.length} rostro${liveFaces.length===1?"":"s"} detectado${liveFaces.length===1?"":"s"}.`;
    }else{
      paintTrackedFace(null);
      composeFocalPoint=null;
      $("face-tracking-label").textContent="Buscando rostro…";
      $("face-tracking-tip").textContent="Acercate un poco y procurá tener buena luz.";
    }
  }catch(error){
    console.warn("Seguimiento facial no disponible:",error);
    $("face-tracking-label").textContent="Detector no disponible";
    $("face-tracking-tip").textContent=error.message||"Comprobá la conexión inicial y volvé a intentarlo.";
    stopFaceTracking();
    toast("No se pudo iniciar el seguimiento facial.");
  }finally{
    faceTrackingBusy=false;
    if(faceTrackingEnabled)faceTrackingTimer=window.setTimeout(runFaceTracking,720);
  }
}

async function startFaceTracking(){
  if(!captureCamera.stream){toast("Primero activá la cámara.");return;}
  if(faceTrackingEnabled){stopFaceTracking();toast("Seguimiento facial desactivado.");return;}
  if(aiComposeEnabled)stopAiComposition();
  faceTrackingEnabled=true;
  selectedFaceCenter=null;
  $("face-track-toggle").setAttribute("aria-pressed","true");
  $("face-track-toggle").classList.add("active");
  $("face-tracking-overlay").hidden=false;
  $("face-tracking-label").textContent="Preparando detector facial…";
  $("face-tracking-tip").textContent="El modelo se descarga una vez y se ejecuta en este dispositivo.";
  runFaceTracking();
}

function selectTrackedFaceAt(clientX,clientY){
  if(!liveFaces.length){toast("Todavía no hay rostros detectados.");return;}
  const rect=$("capture-only-viewfinder").getBoundingClientRect();
  const x=(clientX-rect.left)/rect.width,y=(clientY-rect.top)/rect.height;
  const candidates=liveFaces.map(face=>{
    const mapped=mapDetectionToView({normalized:face.normalized});
    const contains=x>=mapped.left&&x<=mapped.left+mapped.width&&y>=mapped.top&&y<=mapped.top+mapped.height;
    const distance=Math.hypot(x-(mapped.left+mapped.width/2),y-(mapped.top+mapped.height/2));
    return {face,contains,distance};
  }).sort((a,b)=>a.contains===b.contains?a.distance-b.distance:a.contains?-1:1);
  if(!candidates[0]||(!candidates[0].contains&&candidates[0].distance>.18)){
    toast("Tocá dentro del recuadro de un rostro.");return;
  }
  selectedFaceCenter={...candidates[0].face.center};
  currentTrackedFace=candidates[0].face;
  paintTrackedFace(currentTrackedFace);
  toast("Seguimiento fijado en el rostro seleccionado.");
}

function selectLiveSubjectAt(x,y){
  if(!liveDetections.length){toast("Todavía no hay sujetos detectados para seleccionar.");return;}
  const viewfinder=$("capture-only-viewfinder"),rect=viewfinder.getBoundingClientRect();
  const localX=x/rect.width,localY=y/rect.height;
  const candidates=liveDetections.map(item=>{
    const mapped=mapDetectionToView(item);
    const contains=localX>=mapped.left&&localX<=mapped.left+mapped.width&&localY>=mapped.top&&localY<=mapped.top+mapped.height;
    const distance=Math.hypot(localX-(mapped.left+mapped.width/2),localY-(mapped.top+mapped.height/2));
    return {item,contains,distance};
  }).sort((a,b)=>(a.contains===b.contains? a.distance-b.distance : a.contains?-1:1));
  if(!candidates[0]||(!candidates[0].contains&&candidates[0].distance>.24)){
    toast("Mantené pulsado sobre el sujeto que querés destacar.");return;
  }
  selectedLiveDetection=candidates[0].item;
  currentLiveDetection=selectedLiveDetection;
  paintLiveComposition(selectedLiveDetection);
  toast(`Sujeto seleccionado: ${selectedLiveDetection.class}`);
}

function setupSubjectLongPress(){
  const viewfinder=$("capture-only-viewfinder");
  viewfinder.addEventListener("pointerdown",event=>{
    if(event.target.closest("button"))return;
    if(faceTrackingEnabled){selectTrackedFaceAt(event.clientX,event.clientY);return;}
    if(!aiComposeEnabled)return;
    const rect=viewfinder.getBoundingClientRect();
    holdPoint={x:event.clientX-rect.left,y:event.clientY-rect.top};
    holdTimer=window.setTimeout(()=>{
      if(holdPoint){selectLiveSubjectAt(holdPoint.x,holdPoint.y);holdPoint=null;holdTimer=null;}
    },520);
  });
  const cancel=()=>{if(holdTimer){window.clearTimeout(holdTimer);holdTimer=null;}holdPoint=null;};
  viewfinder.addEventListener("pointerup",cancel);
  viewfinder.addEventListener("pointercancel",cancel);
  viewfinder.addEventListener("pointerleave",cancel);
  viewfinder.addEventListener("contextmenu",event=>{if(aiComposeEnabled)event.preventDefault();});
}

async function activateCaptureOnlyCamera(){
  try{
    $("capture-only-start").disabled=true;
    const cameraInfo=await captureCamera.start(captureQuality);
    if(cameraInfo?.stillAvailable&&cameraInfo.width&&cameraInfo.height){
      captureOriginalRatio=cameraInfo.width/cameraInfo.height;
    }else if(captureCamera.video.videoWidth&&captureCamera.video.videoHeight){
      captureOriginalRatio=captureCamera.video.videoWidth/captureCamera.video.videoHeight;
    }
    updateCaptureQualityNote(cameraInfo);
    captureBlob=null;currentBlob=null;captureSaved=false;
    stopAiComposition();
    if(capturePreviewUrl){URL.revokeObjectURL(capturePreviewUrl);capturePreviewUrl=null;}
    $("capture-only-preview").hidden=true;
    $("capture-only-viewfinder").classList.remove("is-reviewing");
    $("capture-only-video").hidden=false;
    $("capture-only-placeholder").hidden=true;
    $("capture-result-controls").hidden=true;
    $("capture-live-controls").hidden=false;
    $("capture-only-shutter").disabled=false;
    $("analyze-button").disabled=true;
    $("open-analysis").disabled=true;
    $("capture-only-status").textContent="VISTA EN DIRECTO";
    updateCaptureRatioUI();
    configureCaptureDeviceControls();
    startLiveGuidance();
    toast("Cámara activada");
  }catch(error){
    $("capture-only-video").hidden=true;
    $("capture-only-placeholder").hidden=false;
    toast(error.message||"No se pudo activar la cámara.");
  }finally{
    $("capture-only-start").disabled=false;
  }
}

$("capture-only-start").addEventListener("click",activateCaptureOnlyCamera);
$("ai-compose-toggle").addEventListener("click",startAiComposition);
$("face-track-toggle").addEventListener("click",startFaceTracking);

document.querySelectorAll("[data-capture-mode]").forEach(button=>button.addEventListener("click",()=>{
  const next=button.dataset.captureMode;
  if(next==="hdr"&&button.disabled){toast("HDR requiere control de exposición compatible con este dispositivo.");return;}
  captureMode=next;
  try{localStorage.setItem(CAPTURE_MODE_KEY,captureMode);}catch{}
  updateCaptureModeUI();
  toast(captureMode==="hdr"?"HDR de tres exposiciones seleccionado.":captureMode==="night"?"Modo noche: mantené el teléfono quieto durante la ráfaga.":"Modo foto seleccionado.");
}));
$("auto-frame-toggle").addEventListener("click",()=>{
  if(!aiComposeEnabled){toast("Activá primero la guía IA para localizar un sujeto.");return;}
  autoFrameEnabled=!autoFrameEnabled;
  const button=$("auto-frame-toggle");
  button.setAttribute("aria-pressed",String(autoFrameEnabled));
  button.textContent=`Autoencuadre: ${autoFrameEnabled?"ON":"OFF"}`;
  toast(autoFrameEnabled?(composeFocalPoint?"El disparo priorizará el sujeto detectado.":"El autoencuadre se aplicará cuando se detecte un sujeto."):"Autoencuadre desactivado");
});
setupSubjectLongPress();

$("capture-only-shutter").addEventListener("click",async()=>{
  const shutter=$("capture-only-shutter");
  shutter.disabled=true;
  try{
    if(captureCamera.video.videoWidth&&captureCamera.video.videoHeight){
      captureOriginalRatio=captureCamera.video.videoWidth/captureCamera.video.videoHeight;
    }
    const framingPoint=faceTrackingEnabled&&currentTrackedFace
      ?currentTrackedFace.center
      :(autoFrameEnabled?composeFocalPoint:null);
    const zoomState=captureCamera.getZoomState();
    const userZoom=zoomState.mode==="digital"?zoomState.value:1;
    const finalZoom=Math.min(3,userZoom*(framingPoint?1.12:1));
    // Durante las ráfagas se pausa la inferencia en vivo para reservar recursos a la captura.
    if(captureMode!=="photo"){
      stopAiComposition();
      stopFaceTracking();
    }
    let blob=null;
    let computationalInfo=null;
    if(captureMode==="hdr"){
      const bracket=await captureCamera.captureExposureBracket(captureAspect,framingPoint,finalZoom,captureQuality,status=>{
        $("capture-only-status").textContent=status.toUpperCase();
        $("camera-live-info").querySelector("p").textContent=status;
      });
      const profile=PHOTO_QUALITY_PRESETS[captureQuality];
      computationalInfo=await mergeComputationalFrames(bracket.frames,{
        mode:"hdr",maxDimension:Math.min(profile.maxDimension,2200),jpegQuality:profile.jpegQuality,
        onProgress:status=>{$("capture-only-status").textContent=status.toUpperCase();$("camera-live-info").querySelector("p").textContent=status;}
      });
      blob=computationalInfo.blob;
      captureCamera.lastCaptureInfo={...captureCamera.lastCaptureInfo,label:profile.label,width:computationalInfo.width,height:computationalInfo.height,megapixels:computationalInfo.megapixels,bytes:computationalInfo.bytes,mode:"HDR",frames:bracket.frames.length,source:bracket.source,processingLimit:computationalInfo.maxDimension};
    }else if(captureMode==="night"){
      const burst=await captureCamera.captureNightBurst(captureAspect,framingPoint,finalZoom,captureQuality,status=>{
        $("capture-only-status").textContent=status.toUpperCase();
        $("camera-live-info").querySelector("p").textContent=status;
      });
      const profile=PHOTO_QUALITY_PRESETS[captureQuality];
      computationalInfo=await mergeComputationalFrames(burst.frames,{
        mode:"night",maxDimension:Math.min(profile.maxDimension,2200),jpegQuality:profile.jpegQuality,
        onProgress:status=>{$("capture-only-status").textContent=status.toUpperCase();$("camera-live-info").querySelector("p").textContent=status;}
      });
      blob=computationalInfo.blob;
      captureCamera.lastCaptureInfo={...captureCamera.lastCaptureInfo,label:profile.label,width:computationalInfo.width,height:computationalInfo.height,megapixels:computationalInfo.megapixels,bytes:computationalInfo.bytes,mode:"Noche",frames:burst.frames.length,source:burst.source,exposureAdjusted:burst.exposureAdjusted,processingLimit:computationalInfo.maxDimension};
    }else{
      blob=await captureCamera.capture(captureAspect,framingPoint,finalZoom,captureQuality);
    }
    if(!blob){toast("La cámara todavía no está lista.");return;}
    const captureInfo=captureCamera.lastCaptureInfo;
    if(captureInfo?.width&&captureInfo?.height){
      captureOriginalRatio=captureInfo.width/captureInfo.height;
      const modeText=captureInfo.mode?`${captureInfo.mode} · ${captureInfo.frames} tomas · `:"";
      const resolutionNote=captureInfo.processingLimit?` · salida limitada a ${captureInfo.processingLimit} px para procesar en el teléfono`:"";
      $("camera-live-info").querySelector("p").textContent=`${modeText}${captureInfo.label} · ${captureInfo.width} × ${captureInfo.height} px · ${captureInfo.megapixels} MP${resolutionNote}.`;
    }
    showImage(blob,true);
    if(captureInfo)updateCaptureQualityNote({width:captureInfo.width,height:captureInfo.height,stillAvailable:String(captureInfo.source||"").includes("sensor")});
    toast(captureInfo?`Foto ${captureInfo.mode||captureInfo.label} · ${captureInfo.megapixels} MP`:"Fotografía capturada");
  }catch(error){
    console.error(error);
    toast(error.message||"No se pudo tomar la fotografía.");
  }finally{
    shutter.disabled=!captureCamera.stream;
    $("capture-only-status").textContent=captureCamera.stream?"VISTA EN DIRECTO":"FOTOGRAFÍA LISTA";
  }
});

$("capture-only-retake").addEventListener("click",activateCaptureOnlyCamera);
$("capture-import-button").addEventListener("click",()=>$("file-input").click());
$("capture-only-save").addEventListener("click",async()=>{
  if(!captureBlob||captureSaved)return;
  const button=$("capture-only-save");button.disabled=true;
  try{
    await gallery.add(captureBlob);
    captureSaved=true;button.textContent="Guardada en galería";
    toast("Fotografía guardada en la galería local");
  }catch(error){console.error(error);toast(error.message||"No se pudo guardar la fotografía.");}
  finally{button.disabled=false;}
});
$("capture-only-download").addEventListener("click",()=>{
  if(!captureBlob)return;
  const link=document.createElement("a"),url=URL.createObjectURL(captureBlob);
  const stamp=new Date().toISOString().replace(/[:.]/g,"-");
  link.href=url;link.download=`lumina-${captureAspect.replace(":","x")}-${stamp}.jpg`;
  document.body.append(link);link.click();link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$("capture-only-share").addEventListener("click",()=>sharePhotoBlob(captureBlob||currentBlob,"lumina-capture.jpg"));

$("capture-quality").value=captureQuality;
updateCaptureQualityNote();
$("capture-quality").addEventListener("change",async event=>{
  const next=event.target.value;
  captureQuality=next;
  try{localStorage.setItem(CAPTURE_QUALITY_KEY,next);}catch{}
  try{
    const info=await captureCamera.setQualityProfile(next);
    updateCaptureQualityNote(info);
    const label=$("capture-quality").selectedOptions[0]?.textContent||"Calidad";
    toast(`${label} seleccionada`);
  }catch(error){
    console.warn("No se pudo cambiar la calidad de captura.",error);
    updateCaptureQualityNote(captureCamera.getCaptureInfo());
    toast("Se guardó la calidad; la cámara mantiene su resolución disponible.");
  }
});

document.querySelectorAll(".ratio-option").forEach(button=>button.addEventListener("click",()=>{
  if(captureBlob)return;
  captureAspect=button.dataset.ratio;
  updateCaptureRatioUI();
  $("capture-ratio-menu").hidden=true;
  $("ratio-menu-toggle").setAttribute("aria-expanded","false");
}));

$("ratio-menu-toggle").addEventListener("click",()=>{
  const open=$("ratio-menu-toggle").getAttribute("aria-expanded")==="true";
  $("ratio-menu-toggle").setAttribute("aria-expanded",String(!open));
  $("capture-ratio-menu").hidden=open;
});
$("camera-settings-toggle").addEventListener("click",()=>{
  $("device-controls").open=!$("device-controls").open;
  $("camera-settings-toggle").setAttribute("aria-expanded",String($("device-controls").open));
});
$("device-controls").addEventListener("toggle",()=>$("camera-settings-toggle").setAttribute("aria-expanded",String($("device-controls").open)));
$("camera-gallery-shortcut").addEventListener("click",()=>switchTab("gallery"));
$("capture-only-edit").addEventListener("click",()=>{
  if(!captureBlob)return;
  editor.load(captureBlob);
  $("editor-status").textContent="FOTO CARGADA";
  switchTab("editor");
});
$("open-analysis").addEventListener("click",()=>$("analyze-button").click());
$("close-analysis").addEventListener("click",closeAnalysisSheet);
$("close-analysis-backdrop").addEventListener("click",closeAnalysisSheet);
function closeAnalysisSheet(){
  $("analysis-sheet").hidden=true;
  document.body.classList.remove("sheet-open");
}
window.addEventListener("keydown",event=>{if(event.key==="Escape"&&!$("analysis-sheet").hidden)closeAnalysisSheet();});

$("capture-grid-toggle").addEventListener("click",()=>{
  const visible=$("capture-grid-toggle").getAttribute("aria-pressed")==="true";
  $("capture-grid-toggle").setAttribute("aria-pressed",String(!visible));
  $("capture-grid-lines").hidden=visible;
});

$("capture-zoom").addEventListener("input",event=>{
  const value=Number(event.target.value);
  $("capture-zoom-output").textContent=`${value.toFixed(1)}×`;
  if(zoomControlMode==="digital")captureCamera.setSoftwareZoom(value).catch(error=>console.warn(error));
});
$("capture-zoom").addEventListener("change",async event=>{
  try{
    const value=Number(event.target.value);
    if(zoomControlMode==="hardware")await captureCamera.setControl("zoom",value);
    else await captureCamera.setSoftwareZoom(value);
    const note=$("capture-zoom-note");
    if(note&&zoomControlMode==="digital")note.textContent=value>1?"Zoom digital activo: el recorte reduce el detalle disponible.":"Vista sin ampliación digital.";
  }catch(error){toast("El navegador no permitió cambiar el zoom.");console.warn(error);}
});
$("capture-exposure").addEventListener("input",event=>{
  const value=Number(event.target.value);$("capture-exposure-output").textContent=`${value>0?"+":""}${value.toFixed(1)} EV`;
});
$("capture-exposure").addEventListener("change",async event=>{
  try{await captureCamera.setControl("exposureCompensation",Number(event.target.value));}
  catch(error){toast("El navegador no permitió cambiar la exposición.");console.warn(error);}
});
$("capture-focus").addEventListener("change",async event=>{
  try{await captureCamera.setControl("focusMode",event.target.value);}
  catch(error){toast("El navegador no permitió cambiar el enfoque.");console.warn(error);}
});

$("detect-subjects-button").addEventListener("click",async()=>{
  if(!currentBlob){toast("Primero tomá o importá una fotografía.");return;}
  const button=$("detect-subjects-button");button.disabled=true;
  $("subjects-preview").hidden=true;$("subjects-list").replaceChildren();
  try{
    const result=await detectObjects(currentBlob,status=>{$("subjects-status").textContent=status;});
    const canvas=$("subjects-preview"),context=canvas.getContext("2d");
    const bitmap=await createImageBitmap(currentBlob);
    canvas.width=result.width;canvas.height=result.height;
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
    const lineWidth=Math.max(2,canvas.width*.004);
    context.lineWidth=lineWidth;context.font=`${Math.max(12,Math.round(canvas.width*.027))}px system-ui`;
    context.textBaseline="top";
    result.items.forEach(item=>{
      const [x,y,w,h]=item.bbox,label=`${item.class} ${Math.round(item.score*100)}%`;
      context.strokeStyle="#efd8b9";context.fillStyle="#efd8b9";context.strokeRect(x,y,w,h);
      const textWidth=context.measureText(label).width+12,textHeight=Math.max(20,Math.round(canvas.width*.04));
      const labelY=Math.max(0,y-textHeight);
      context.fillRect(x,labelY,textWidth,textHeight);context.fillStyle="#151b24";context.fillText(label,x+6,labelY+3);
    });
    canvas.hidden=!result.items.length;
    if(!result.items.length){$("subjects-status").textContent="No se detectaron objetos con suficiente confianza en esta imagen.";}
    else $("subjects-status").textContent=`Se detectaron ${result.items.length} elemento${result.items.length===1?"":"s"}.`;
    result.items.forEach(item=>{
      const row=document.createElement("div");row.className="subject-result-row";
      const name=document.createElement("strong"),confidence=document.createElement("span");
      name.textContent=item.class;confidence.textContent=`${Math.round(item.score*100)}% de confianza`;
      row.append(name,confidence);$("subjects-list").append(row);
    });
    toast("Detección local completada");
  }catch(error){
    console.error(error);$("subjects-status").textContent=error.message||"No se pudo ejecutar la detección.";
    toast("No se pudo cargar el detector local.");
  }finally{button.disabled=false;button.textContent="Volver a detectar";}
});

document.querySelectorAll(".camera-toolbar [data-tab], .back-camera").forEach(button=>button.addEventListener("click",()=>switchTab(button.dataset.tab)));
document.querySelectorAll(".analysis-tab").forEach(button=>button.addEventListener("click",()=>setAnalysisTab(button.dataset.analysisTab)));
document.querySelectorAll(".editor-tab").forEach(button=>button.addEventListener("click",()=>setEditorTab(button.dataset.editorTab)));


$("file-input").addEventListener("change",event=>{
  const file=event.target.files?.[0];
  if(file){showImage(file);toast("Fotografía importada");}
  event.target.value="";
});

function renderFilterRecommendations(recommendations){
  const container=$("filter-recommendations");
  container.replaceChildren();
  recommendations.forEach((recommendation,index)=>{
    const button=document.createElement("button");
    button.type="button";button.className="filter-recommendation";
    button.dataset.preset=recommendation.preset;
    const swatch=document.createElement("span");swatch.className=`filter-look-swatch look-${recommendation.id}`;
    const header=document.createElement("span");header.className="filter-recommendation-top";
    const title=document.createElement("strong");title.textContent=recommendation.label;
    const tag=document.createElement("em");tag.textContent=index===0?"MÁS RECOMENDADO":recommendation.tone;
    header.append(title,tag);
    const description=document.createElement("small");description.textContent=recommendation.description;
    const action=document.createElement("b");action.textContent="Aplicar look →";
    button.append(swatch,header,description,action);
    button.addEventListener("click",()=>applyAiLook(recommendation.preset,recommendation.label));
    container.append(button);
  });
}

async function applyAiLook(preset,label){
  if(!currentBlob){toast("Primero capturá o importá una fotografía.");return;}
  try{
    await editor.load(currentBlob);
    editor.applyPreset(preset);
    syncControls();
    $("editor-status").textContent=`LOOK IA · ${label.toUpperCase()}`;
    switchTab("editor");
    setEditorTab("looks");
    toast(`Look ${label} aplicado. Podés afinarlo en el editor.`);
  }catch(error){console.error(error);toast("No se pudo aplicar el look recomendado.");}
}

async function cropCurrentPhotoAround(blob, focalPoint, zoom=1.12){
  const bitmap=await createImageBitmap(blob);
  try{
    const crop=getCenteredCrop(bitmap.width,bitmap.height,"original",focalPoint,zoom);
    const canvas=document.createElement("canvas");
    canvas.width=crop.width;canvas.height=crop.height;
    const context=canvas.getContext("2d",{alpha:false});
    context.drawImage(bitmap,crop.sx,crop.sy,crop.sw,crop.sh,0,0,canvas.width,canvas.height);
    return await new Promise((resolve,reject)=>canvas.toBlob(result=>result?resolve(result):reject(new Error("No se pudo preparar el recorte.")),"image/jpeg",.95));
  }finally{bitmap.close?.();}
}

async function applyPhotographerProfile(){
  if(!currentBlob){toast("Primero capturá o importá una fotografía.");return;}
  const prefs=savePhotographerPreferences(false);
  const recipe=getPhotographerRecipe(prefs.profile,prefs.framing,prefs.look);
  try{
    let source=currentBlob;
    let focalPoint=null;
    if(prefs.profile==="portrait"){
      try{
        const portrait=await ensurePortraitAnalysis(currentBlob,status=>{$("photographer-recipe-description").textContent=status;});
        focalPoint=getLargestFaceFocus(portrait);
        if(!focalPoint){
          const detection=await detectObjects(currentBlob);
          const person=detection.items.filter(item=>item.class==="person").sort((a,b)=>b.score-a.score)[0];
          if(person){const [x,y,w,h]=person.bbox;focalPoint={x:(x+w/2)/detection.width,y:(y+h/2)/detection.height};}
        }
        if(!focalPoint)toast("No se detectó un rostro o una persona con claridad. Se conservará el encuadre general.");
      }catch(error){console.warn("La detección facial no está disponible; se conserva el encuadre original.",error);toast("No se pudo detectar el rostro. Se aplicará el estilo sin recorte inteligente.");}
    }else if(currentLiveDetection?.normalized){
      const [x,y,w,h]=currentLiveDetection.normalized;
      focalPoint={x:x+w/2,y:y+h/2};
    }
    if(recipe.zoom>1||focalPoint){
      source=await cropCurrentPhotoAround(currentBlob,focalPoint||{x:.5,y:.5},recipe.zoom);
    }
    await editor.load(source);
    editor.applyPreset(recipe.preset);
    syncControls();
    $("editor-status").textContent=`FOTÓGRAFO LUMINA · ${recipe.profile.signature.toUpperCase()}`;
    switchTab("editor");
    setEditorTab("looks");
    toast(`${recipe.profile.label}: ${recipe.advice}`);
  }catch(error){console.error(error);toast(error.message||"No se pudo aplicar el perfil fotográfico.");}
}

function updatePhotographerSettingsFromUI(){
  renderPhotographerRecipePreview();
}

document.querySelectorAll("[data-profile-option]").forEach(button=>button.addEventListener("click",()=>{
  const current=getCurrentPhotographerPreferences();
  const nextProfile=button.dataset.profileOption;
  const defaultFraming=nextProfile==="landscape"?"balanced":"balanced";
  populatePhotographerControls(nextProfile,defaultFraming,current.look);
}));
$("photographer-framing").addEventListener("change",updatePhotographerSettingsFromUI);
$("photographer-look").addEventListener("change",updatePhotographerSettingsFromUI);
$("save-photographer-settings").addEventListener("click",()=>savePhotographerPreferences(true));
$("apply-photographer").addEventListener("click",applyPhotographerProfile);


$("analyze-button").addEventListener("click",async()=>{
  if(!currentBlob){toast("Primero tomá o importá una fotografía.");return;}
  const sheet=$("analysis-sheet");
  sheet.hidden=false;
  document.body.classList.add("sheet-open");
  const button=$("analyze-button");
  button.disabled=true;
  $("open-analysis").disabled=true;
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
    renderFilterRecommendations(getFilterRecommendations(result.scene.key,result));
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
    button.innerHTML='Analizar de nuevo ↻';
    $("open-analysis").disabled=false;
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

async function runPortraitAnalysis(){
  if(!currentBlob){toast("Primero tomá o importá una fotografía.");return;}
  const button=$("portrait-analyze-button");
  button.disabled=true;
  $("portrait-detection-status").textContent="Preparando análisis local…";
  try{
    const result=await ensurePortraitAnalysis(currentBlob,status=>$("portrait-detection-status").textContent=status);
    const count=result.faces.length;
    $("portrait-face-count").textContent=String(count);
    $("portrait-detection-status").textContent=count
      ?`${count} ${count===1?"rostro detectado":"rostros detectados"}. Fondo separado; podés ajustar el desenfoque.`
      :"No se encontró un rostro claro. La separación de persona puede funcionar igualmente si el sujeto está bien iluminado.";
    $("portrait-blur-amount").disabled=false;
    $("portrait-apply-blur").disabled=false;
    toast("Análisis de retrato completado localmente.");
  }catch(error){
    console.error(error);
    $("portrait-detection-status").textContent=error.message||"No se pudo analizar el retrato.";
    toast(error.message||"No se pudo analizar el retrato.");
  }finally{button.disabled=false;}
}

$("portrait-analyze-button").addEventListener("click",runPortraitAnalysis);
$("portrait-blur-amount").addEventListener("input",event=>{
  $("portrait-blur-output").textContent=`${event.target.value} / 20`;
});
$("portrait-apply-blur").addEventListener("click",async()=>{
  if(!currentBlob){toast("No hay una fotografía cargada.");return;}
  const button=$("portrait-apply-blur");button.disabled=true;
  try{
    const analysis=await ensurePortraitAnalysis(currentBlob,status=>$("portrait-detection-status").textContent=status);
    $("portrait-detection-status").textContent="Aplicando desenfoque al fondo…";
    const result=await renderPortraitBokeh(analysis,Number($("portrait-blur-amount").value),6000);
    await editor.load(result.blob);
    syncControls();
    $("editor-status").textContent=`RETRATO · FONDO DESENFOCADO · ${result.width} × ${result.height}`;
    $("portrait-detection-status").textContent=`Desenfoque aplicado · intensidad ${result.blurAmount}/20. Podés seguir ajustando la foto.`;
    toast("Desenfoque de fondo aplicado. El original sigue intacto.");
  }catch(error){
    console.error(error);
    $("portrait-detection-status").textContent=error.message||"No se pudo aplicar el efecto.";
    toast(error.message||"No se pudo aplicar el desenfoque.");
  }finally{button.disabled=false;}
});

$("editor-import").addEventListener("click",()=>$("file-input").click());
$("save-photo").addEventListener("click",async()=>{
  try{
    const blob=await editor.exportBlob();
    await gallery.add(blob);
    toast("Foto guardada en este dispositivo");
    switchTab("gallery");
  }catch(error){console.error(error);toast(error.message||"No se pudo guardar la foto");}
});
$("share-edited-photo").addEventListener("click",async()=>{try{const blob=await editor.exportBlob();await sharePhotoBlob(blob,"lumina-edited.jpg");}catch(error){console.error(error);toast(error.message||"No se pudo exportar la edición.");}});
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

populatePhotographerControls(photographerPrefs.profile,photographerPrefs.framing,photographerPrefs.look);
updateCaptureModeUI();
$("hdr-mode-toggle").disabled=true;
$("share-edited-photo").disabled=true;
$("portrait-blur-output").textContent=`${$("portrait-blur-amount").value} / 20`;
updateCaptureRatioUI();
window.addEventListener("resize",updateCaptureRatioUI);
history.render();
gallery.refresh().catch(error=>{console.error(error);toast("No se pudo abrir la galería local.");});
if("serviceWorker" in navigator&&location.protocol!=="file:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(error=>console.warn("Service worker no disponible",error)));
}
window.addEventListener("beforeunload",()=>{captureCamera.stop();stopFaceTracking();releaseCurrentPortraitAnalysis();if(guidanceTimer)window.clearInterval(guidanceTimer);if(capturePreviewUrl)URL.revokeObjectURL(capturePreviewUrl);});
