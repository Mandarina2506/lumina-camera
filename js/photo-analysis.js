// Métricas clásicas locales: no usan una API ni envían píxeles fuera del dispositivo.
export async function analyzeImage(blob){
  const bitmap=await createImageBitmap(blob);
  const max=320,scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
  const w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale));
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(bitmap,0,0,w,h);
  const {data}=ctx.getImageData(0,0,w,h);bitmap.close?.();
  const gray=new Float32Array(w*h);
  let sum=0,sumSq=0,sat=0,under=0,over=0,highlight=0,shadow=0,red=0,blue=0;
  for(let i=0,p=0;i<data.length;i+=4,p++){
    const r=data[i],g=data[i+1],b=data[i+2];
    const y=.2126*r+.7152*g+.0722*b;gray[p]=y;sum+=y;sumSq+=y*y;
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b);sat+=(mx===0?0:(mx-mn)/mx);
    red+=r;blue+=b;
    if(y<18)under++;if(y>238)over++;if(y<28)shadow++;if(y>235)highlight++;
  }
  const n=gray.length,brightness=sum/n,variance=Math.max(0,sumSq/n-brightness*brightness),contrast=Math.sqrt(variance);
  let lapSum=0,lapSq=0,count=0;
  let weightedX=0,weightedY=0,totalWeight=0;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x,v=4*gray[i]-gray[i-1]-gray[i+1]-gray[i-w]-gray[i+w];
    lapSum+=v;lapSq+=v*v;count++;
    const edge=Math.abs(gray[i-1]-gray[i+1])+Math.abs(gray[i-w]-gray[i+w]);
    const chroma=(Math.max(data[i*4],data[i*4+1],data[i*4+2])-Math.min(data[i*4],data[i*4+1],data[i*4+2]));
    const weight=edge*.72+chroma*.28;
    weightedX+=x*weight;weightedY+=y*weight;totalWeight+=weight;
  }
  const sharp=Math.sqrt(Math.max(0,lapSq/Math.max(1,count)-(lapSum/Math.max(1,count))**2));
  const xFocus=totalWeight?weightedX/totalWeight/Math.max(1,w-1):.5;
  const yFocus=totalWeight?weightedY/totalWeight/Math.max(1,h-1):.5;
  const avgSat=sat/n,shadowPct=shadow/n*100,highlightPct=highlight/n*100;
  const exposureScore=Math.max(0,Math.min(100,100-Math.abs(brightness-128)*.78-(under/n+over/n)*45));
  let lightingAdvice;
  if(brightness<75)lightingAdvice="La imagen está oscura. Probá orientar el sujeto hacia una fuente de luz suave; al editar, levantá las sombras antes de subir mucho la exposición.";
  else if(brightness>190)lightingAdvice="La imagen está muy luminosa. Reducí las altas luces y revisá si el cielo o las superficies claras perdieron detalle.";
  else if(shadowPct>20)lightingAdvice="Hay una proporción alta de sombras profundas. Cambiá ligeramente el ángulo respecto de la luz o suavizá el contraste.";
  else if(highlightPct>18)lightingAdvice="Hay muchas altas luces cercanas al blanco. Evitá la luz directa intensa y reducí la exposición si todavía estás capturando.";
  else if(contrast<34)lightingAdvice="La luz es bastante plana. Probá una fuente lateral suave para crear volumen sin perder detalle en las sombras.";
  else lightingAdvice="La distribución general de luz parece razonable. Conservá detalle tanto en las zonas claras como en las sombras.";

  const thirds=[[1/3,1/3],[2/3,1/3],[1/3,2/3],[2/3,2/3]];
  const nearest=Math.min(...thirds.map(([x,y])=>Math.hypot(xFocus-x,yFocus-y)));
  const compositionScore=Math.round(Math.max(25,Math.min(96,100-nearest*145)));
  let compositionAdvice;
  if(xFocus>.42&&xFocus<.58&&yFocus>.42&&yFocus<.58)
    compositionAdvice="El peso visual estimado está cerca del centro. Funciona para simetría o un retrato frontal; para una imagen más dinámica, probá desplazar el sujeto hacia un tercio.";
  else if(compositionScore>=75)
    compositionAdvice="El peso visual estimado se aproxima a una intersección de tercios. Revisá que haya espacio suficiente hacia la dirección de la mirada o el movimiento.";
  else
    compositionAdvice="El peso visual estimado está desplazado. Comprobá que el encuadre tenga equilibrio y que el elemento principal no quede demasiado pegado al borde.";
  const lightingScore=Math.round(Math.max(15,Math.min(100,exposureScore-(shadowPct+highlightPct)*.18)));
  const sharpnessScore=Math.round(Math.max(10,Math.min(100,sharp*1.35)));
  const colorScore=Math.round(Math.max(15,Math.min(100,avgSat<.08?62:avgSat<.18?78:avgSat<.5?94:avgSat<.68?77:56)));
  const overallScore=Math.round(compositionScore*.25+lightingScore*.3+sharpnessScore*.25+colorScore*.2);
  const summary=overallScore>=85?"La toma tiene una base técnica sólida. Los ajustes pueden ser sutiles.":overallScore>=70?"La toma funciona, pero hay uno o dos aspectos técnicos que conviene revisar.":overallScore>=50?"La fotografía necesita algunos ajustes. Priorizá la luz y el encuadre antes de aplicar estilos.":"La toma presenta varias limitaciones técnicas. Revisá primero la iluminación y la estabilidad al capturar.";
  let recommendation;
  if(lightingScore<=sharpnessScore&&lightingScore<=compositionScore)recommendation=lightingAdvice;
  else if(sharpnessScore<=compositionScore)recommendation="La nitidez estimada es baja. Sostené el teléfono con firmeza, limpiá la lente y tocá el punto principal para enfocar.";
  else recommendation=compositionAdvice;
  const temperature=red/n-blue/n;
  const temperatureLabel=temperature>9?"Cálida":temperature< -9?"Fría":"Neutra";
  return {
    brightness:Math.round(brightness),contrastLabel:contrast<35?"Bajo":contrast>75?"Alto":"Medio",
    saturationLabel:avgSat<.18?"Suave":avgSat>.48?"Intensa":"Media",
    sharpnessLabel:sharp<13?"Baja":sharp>45?"Alta":"Media",
    exposureScore:Math.round(exposureScore),exposureLabel:exposureScore>75?"Equilibrada":exposureScore>48?"Revisar":"Desbalanceada",
    composition:{advice:compositionAdvice,x:Math.round(xFocus*100),y:Math.round(yFocus*100),score:compositionScore},
    lighting:{advice:lightingAdvice,shadows:Math.round(shadowPct),highlights:Math.round(highlightPct),temperature:temperatureLabel,score:lightingScore},
    evaluation:{overall:overallScore,summary,composition:compositionScore,lighting:lightingScore,sharpness:sharpnessScore,color:colorScore},
    recommendation
  };
}
