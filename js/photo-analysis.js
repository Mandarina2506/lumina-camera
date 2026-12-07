// Análisis clásico en el dispositivo. No se envían píxeles a ningún servidor.
// Las métricas son heurísticas fotográficas, no detecciones semánticas certificadas.

const clamp=(value,min=0,max=100)=>Math.max(min,Math.min(max,value));
const mean=(values)=>values.length?values.reduce((a,b)=>a+b,0)/values.length:0;

export async function analyzeImage(blob){
  const bitmap=await createImageBitmap(blob);
  const maxDimension=320;
  const scale=Math.min(1,maxDimension/Math.max(bitmap.width,bitmap.height));
  const width=Math.max(1,Math.round(bitmap.width*scale));
  const height=Math.max(1,Math.round(bitmap.height*scale));
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=height;
  const context=canvas.getContext("2d",{willReadFrequently:true});
  if(!context){bitmap.close?.();throw new Error("No se pudo preparar la imagen para el análisis.");}
  context.drawImage(bitmap,0,0,width,height);
  const {data}=context.getImageData(0,0,width,height);
  bitmap.close?.();

  const total=width*height;
  const gray=new Float32Array(total);
  const rowEdgeEnergy=new Float32Array(height);
  const quadrantBrightness=[[],[],[],[]];
  let sum=0,sumSq=0,saturationSum=0,veryDark=0,veryBright=0,shadows=0,highlights=0;
  let red=0,green=0,blue=0;
  let centerSum=0,centerCount=0,borderSum=0,borderCount=0;
  let leftSum=0,leftCount=0,rightSum=0,rightCount=0;
  let topSum=0,topCount=0,bottomSum=0,bottomCount=0;

  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      const pixel=y*width+x,index=pixel*4;
      const r=data[index],g=data[index+1],b=data[index+2];
      const luminance=.2126*r+.7152*g+.0722*b;
      gray[pixel]=luminance;sum+=luminance;sumSq+=luminance*luminance;
      red+=r;green+=g;blue+=b;
      const maximum=Math.max(r,g,b),minimum=Math.min(r,g,b);
      saturationSum+=maximum===0?0:(maximum-minimum)/maximum;
      if(luminance<18)veryDark++;
      if(luminance>238)veryBright++;
      if(luminance<28)shadows++;
      if(luminance>235)highlights++;

      const isCenter=x>width*.25&&x<width*.75&&y>height*.25&&y<height*.75;
      if(isCenter){centerSum+=luminance;centerCount++;}
      else{borderSum+=luminance;borderCount++;}
      if(x<width/2){leftSum+=luminance;leftCount++;}else{rightSum+=luminance;rightCount++;}
      if(y<height/2){topSum+=luminance;topCount++;}else{bottomSum+=luminance;bottomCount++;}
      const quadrant=(y<height/2?0:2)+(x<width/2?0:1);
      quadrantBrightness[quadrant].push(luminance);
    }
  }

  const brightness=sum/total;
  const variance=Math.max(0,sumSq/total-brightness*brightness);
  const contrast=Math.sqrt(variance);
  const averageSaturation=saturationSum/total;
  const shadowPct=shadows/total*100;
  const highlightPct=highlights/total*100;

  // Nitidez aproximada con varianza del Laplaciano y centro de peso visual por bordes/color.
  let laplacianSum=0,laplacianSq=0,edgeCount=0;
  let weightedX=0,weightedY=0,totalWeight=0;
  const lineDirections=[0,0,0,0];
  for(let y=1;y<height-1;y++){
    for(let x=1;x<width-1;x++){
      const index=y*width+x;
      const left=gray[index-1],right=gray[index+1],up=gray[index-width],down=gray[index+width];
      const laplacian=4*gray[index]-left-right-up-down;
      laplacianSum+=laplacian;laplacianSq+=laplacian*laplacian;edgeCount++;
      const gx=right-left,gy=down-up;
      const magnitude=Math.hypot(gx,gy);
      rowEdgeEnergy[y]+=Math.abs(gy);
      const chroma=Math.max(data[index*4],data[index*4+1],data[index*4+2])-Math.min(data[index*4],data[index*4+1],data[index*4+2]);
      const visualWeight=Math.abs(gx)+Math.abs(gy)+chroma*.25;
      weightedX+=x*visualWeight;weightedY+=y*visualWeight;totalWeight+=visualWeight;
      if(magnitude>12){
        let angle=Math.atan2(gy,gx)+Math.PI/2;
        while(angle<0)angle+=Math.PI;
        while(angle>=Math.PI)angle-=Math.PI;
        const bin=Math.min(3,Math.floor(angle/(Math.PI/4)));
        lineDirections[bin]+=magnitude;
      }
    }
  }
  const sharpness=Math.sqrt(Math.max(0,laplacianSq/Math.max(1,edgeCount)-(laplacianSum/Math.max(1,edgeCount))**2));
  const focusX=totalWeight?weightedX/totalWeight/Math.max(1,width-1):.5;
  const focusY=totalWeight?weightedY/totalWeight/Math.max(1,height-1):.5;

  // Estimación de simetría por comparación de luminancia reflejada en los ejes central horizontal/vertical.
  let horizontalDifference=0,horizontalSamples=0,verticalDifference=0,verticalSamples=0;
  const step=Math.max(1,Math.floor(Math.min(width,height)/120));
  for(let y=0;y<height;y+=step){
    for(let x=0;x<Math.floor(width/2);x+=step){
      horizontalDifference+=Math.abs(gray[y*width+x]-gray[y*width+(width-1-x)]);
      horizontalSamples++;
    }
  }
  for(let y=0;y<Math.floor(height/2);y+=step){
    for(let x=0;x<width;x+=step){
      verticalDifference+=Math.abs(gray[y*width+x]-gray[(height-1-y)*width+x]);
      verticalSamples++;
    }
  }
  const horizontalSimilarity=clamp(100-mean([horizontalDifference/Math.max(1,horizontalSamples)])*.62);
  const verticalSimilarity=clamp(100-mean([verticalDifference/Math.max(1,verticalSamples)])*.62);
  const symmetryScore=Math.round(Math.max(horizontalSimilarity,verticalSimilarity));
  const symmetryAxis=horizontalSimilarity>=verticalSimilarity?"vertical":"horizontal";
  const symmetryLabel=symmetryScore>=78?`Alta · eje ${symmetryAxis}`:symmetryScore>=58?`Moderada · eje ${symmetryAxis}`:"Baja";

  // Posición de una posible línea horizontal. No puede distinguir por sí sola un horizonte real de otros bordes.
  let bestRow=0,bestEnergy=0,totalRowEnergy=0;
  for(let y=2;y<height-2;y++){
    let smooth=0;
    for(let offset=-2;offset<=2;offset++)smooth+=rowEdgeEnergy[y+offset];
    smooth/=5;totalRowEnergy+=smooth;
    if(smooth>bestEnergy){bestEnergy=smooth;bestRow=y;}
  }
  const averageRowEnergy=totalRowEnergy/Math.max(1,height-4);
  const horizonStrength=averageRowEnergy?bestEnergy/averageRowEnergy:0;
  const horizonConfidence=clamp((horizonStrength-1.2)*30);
  const horizonDetected=horizonConfidence>=32&&bestRow>height*.12&&bestRow<height*.9;
  const horizonY=Math.round(bestRow/Math.max(1,height-1)*100);

  const lineTotal=lineDirections.reduce((a,b)=>a+b,0);
  const lineIndex=lineDirections.indexOf(Math.max(...lineDirections));
  const lineRatio=lineTotal?lineDirections[lineIndex]/lineTotal:0;
  const lineNames=["Horizontales","Diagonales ↗","Verticales","Diagonales ↘"];
  const dominantLines=lineTotal>80&&lineRatio>.31?lineNames[lineIndex]:"Sin dirección clara";

  // Distribución regional para alertar sobre contraluz o luz muy desigual.
  const centerBrightness=centerSum/Math.max(1,centerCount);
  const borderBrightness=borderSum/Math.max(1,borderCount);
  const leftBrightness=leftSum/Math.max(1,leftCount);
  const rightBrightness=rightSum/Math.max(1,rightCount);
  const topBrightness=topSum/Math.max(1,topCount);
  const bottomBrightness=bottomSum/Math.max(1,bottomCount);
  const quadrantMeans=quadrantBrightness.map(mean);
  const regionalSpread=Math.max(...quadrantMeans)-Math.min(...quadrantMeans);
  const possibleBacklight=borderBrightness-centerBrightness>20&&borderBrightness>105;
  const unevenLighting=regionalSpread>34||Math.abs(leftBrightness-rightBrightness)>43||Math.abs(topBrightness-bottomBrightness)>43;

  const averageRed=red/total,averageGreen=green/total,averageBlue=blue/total;
  const redBlueBias=averageRed-averageBlue;
  const greenBias=averageGreen-(averageRed+averageBlue)/2;
  let colorCast="Neutra",colorCastAdvice="No aparece una dominante de color marcada. Revisá igualmente si los blancos se ven naturales.";
  if(redBlueBias>9){colorCast="Cálida";colorCastAdvice="La imagen tiene una dominante cálida o rojiza. Si no es intencional, enfriá un poco la temperatura en el editor.";}
  else if(redBlueBias< -9){colorCast="Fría";colorCastAdvice="La imagen tiene una dominante fría o azulada. Probá subir ligeramente la temperatura para neutralizar los blancos.";}
  else if(greenBias>7){colorCast="Verdosa";colorCastAdvice="Se percibe una dominante verdosa. Probá desplazar el matiz hacia magenta de forma suave.";}
  else if(greenBias< -7){colorCast="Magenta";colorCastAdvice="Se percibe una dominante magenta. Probá desplazar el matiz hacia verde de forma suave.";}

  const exposureScore=clamp(100-Math.abs(brightness-128)*.78-(veryDark/total+veryBright/total)*45);
  let lightingAdvice;
  if(brightness<75)lightingAdvice="La toma está oscura en promedio. Buscá una fuente de luz suave o aumentá la exposición con cuidado para no perder detalle en las zonas claras.";
  else if(brightness>190)lightingAdvice="La toma está muy luminosa. Reducí la exposición y revisá si las zonas claras conservaron textura.";
  else if(shadowPct>20)lightingAdvice="Hay bastantes sombras profundas. Probá cambiar el ángulo de la luz o levantar las sombras en el revelado.";
  else if(highlightPct>18)lightingAdvice="Hay muchas zonas próximas al blanco. Evitá la luz directa intensa y recuperá altas luces si todavía conservan información.";
  else if(contrast<34)lightingAdvice="La luz es bastante plana. Una fuente lateral suave puede aportar volumen sin perder detalle.";
  else lightingAdvice="La exposición general parece equilibrada. Comprobá el detalle de las zonas claras y oscuras antes de dar por terminada la toma.";

  if(possibleBacklight)lightingAdvice="El fondo parece bastante más luminoso que el centro. Podría haber contraluz: probá cambiar el ángulo para que una luz suave alcance el sujeto, sin que el fondo quede mucho más expuesto.";
  else if(unevenLighting)lightingAdvice+=" También hay diferencias de luminosidad entre distintas zonas; revisá si son intencionales.";

  const thirds=[[1/3,1/3],[2/3,1/3],[1/3,2/3],[2/3,2/3]];
  const nearestThird=Math.min(...thirds.map(([x,y])=>Math.hypot(focusX-x,focusY-y)));
  let compositionScore=clamp(100-nearestThird*145,25,96);
  compositionScore=clamp(compositionScore+(symmetryScore>78&&Math.abs(focusX-.5)<.14?5:0));
  const compositionAdvice=(focusX>.42&&focusX<.58&&focusY>.42&&focusY<.58)
    ?"El peso visual está cerca del centro. Es útil para una toma simétrica o frontal; para más dinamismo, probá ubicar el sujeto cerca de un tercio."
    :compositionScore>=75
      ?"El peso visual se aproxima a una intersección de tercios. Revisá que quede espacio hacia la dirección de la mirada o el movimiento."
      :"El peso visual está desplazado. Comprobá que el sujeto tenga espacio alrededor y no quede demasiado pegado al borde.";
  const compositionLearning=[];
  if(horizonDetected)compositionLearning.push(`Hay una línea horizontal marcada cerca del ${horizonY}% de la altura. En paisajes, evitá que el horizonte atraviese el centro salvo que busques equilibrio simétrico.`);
  else compositionLearning.push("No se encontró un horizonte claro. En exteriores, revisá que las líneas del fondo no compitan con el sujeto.");
  if(symmetryScore>=78)compositionLearning.push("La distribución parece bastante simétrica. Mantené el teléfono nivelado y dejá márgenes similares a ambos lados.");
  else compositionLearning.push("No hay una simetría fuerte. Podés equilibrar el sujeto con espacio negativo o un elemento secundario.");
  if(dominantLines!=="Sin dirección clara")compositionLearning.push(`Predominan líneas ${dominantLines.toLowerCase()}. Usalas para guiar la mirada hacia el elemento principal.`);

  const lightingScore=clamp(exposureScore-(shadowPct+highlightPct)*.18-(possibleBacklight?8:0)-(unevenLighting?5:0));
  const sharpnessScore=clamp(sharpness*1.35,10,100);
  const colorScore=clamp(averageSaturation<.08?62:averageSaturation<.18?78:averageSaturation<.5?94:averageSaturation<.68?77:56);
  const overallScore=Math.round(compositionScore*.25+lightingScore*.3+sharpnessScore*.25+colorScore*.2);
  const summary=overallScore>=85?"La toma tiene una base técnica sólida. Los ajustes pueden ser sutiles.":overallScore>=70?"La toma funciona, pero hay uno o dos aspectos técnicos que conviene revisar.":overallScore>=50?"La fotografía necesita algunos ajustes. Priorizá la luz y el encuadre antes de aplicar estilos.":"La toma presenta varias limitaciones técnicas. Revisá primero la iluminación y la estabilidad al capturar.";
  let recommendation;
  if(lightingScore<=sharpnessScore&&lightingScore<=compositionScore)recommendation=lightingAdvice;
  else if(sharpnessScore<=compositionScore)recommendation="La nitidez estimada es baja. Sostené el teléfono con firmeza, limpiá la lente y evitá moverlo durante la captura.";
  else recommendation=compositionAdvice;

  const learningTitle=lightingScore<=sharpnessScore&&lightingScore<=compositionScore?"Aprendé a leer la luz":sharpnessScore<=compositionScore?"Mejorá la estabilidad":"Construí un encuadre más claro";
  const learningText=lightingScore<=sharpnessScore&&lightingScore<=compositionScore
    ?"La exposición promedio no cuenta toda la historia. Mirá por separado el sujeto, el fondo, las sombras y las altas luces. Corregí primero la zona más importante de la fotografía."
    :sharpnessScore<=compositionScore
      ?"La nitidez aparente depende del enfoque, la estabilidad, la lente y el movimiento del sujeto. Evitá exagerar el control de enfoque en edición: no recupera detalle que nunca se registró."
      :"La regla de los tercios es una guía, no una obligación. Decidí qué querés que mire primero quien observa la foto y eliminá elementos que distraigan de ese punto.";

  const temperature=redBlueBias>9?"Cálida":redBlueBias< -9?"Fría":"Neutra";
  return {
    brightness:Math.round(brightness),contrastLabel:contrast<35?"Bajo":contrast>75?"Alto":"Medio",
    saturationLabel:averageSaturation<.18?"Suave":averageSaturation>.48?"Intensa":"Media",
    sharpnessLabel:sharpness<13?"Baja":sharpness>45?"Alta":"Media",
    exposureScore:Math.round(exposureScore),exposureLabel:exposureScore>75?"Equilibrada":exposureScore>48?"Revisar":"Desbalanceada",
    composition:{
      advice:compositionAdvice,x:Math.round(focusX*100),y:Math.round(focusY*100),score:Math.round(compositionScore),
      horizon:{detected:horizonDetected,y:horizonY,confidence:Math.round(horizonConfidence)},
      symmetry:{score:symmetryScore,axis:symmetryAxis,label:symmetryLabel},
      lines:{direction:dominantLines,confidence:Math.round(lineRatio*100)},
      learning:compositionLearning.join(" ")
    },
    lighting:{
      advice:lightingAdvice,shadows:Math.round(shadowPct),highlights:Math.round(highlightPct),temperature,score:Math.round(lightingScore),
      colorCast,colorCastAdvice,possibleBacklight,
      backlightAdvice:possibleBacklight?"El fondo es más luminoso que la zona central. Si el sujeto queda oscuro, acercate a una luz frontal suave o tocá sobre el sujeto para medir la exposición.":"No se observa un patrón fuerte de contraluz según el brillo regional. Revisá igualmente el sujeto y el fondo en la vista previa.",
      unevenLighting,unevenAdvice:unevenLighting?"La luminosidad cambia bastante entre regiones. Girá el encuadre o buscá una luz más uniforme si esa diferencia no es intencional.":"La luminosidad está relativamente distribuida entre las regiones analizadas.",
      learning:colorCastAdvice
    },
    metrics:{symmetry:symmetryScore,horizon:horizonY,lineDirection:dominantLines},
    evaluation:{overall:overallScore,summary,composition:Math.round(compositionScore),lighting:Math.round(lightingScore),sharpness:Math.round(sharpnessScore),color:Math.round(colorScore)},
    recommendation,learningTitle,learningText,
    internal:{veryDark:Math.round(veryDark/total*100),veryBright:Math.round(veryBright/total*100),regionalSpread:Math.round(regionalSpread)}
  };
}
