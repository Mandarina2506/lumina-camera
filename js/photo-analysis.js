// Análisis clásico local: no usa una API ni envía píxeles fuera del dispositivo.
export async function analyzeImage(blob){
  const bitmap=await createImageBitmap(blob);
  const max=320,scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
  const w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale));
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(bitmap,0,0,w,h);
  const {data}=ctx.getImageData(0,0,w,h);bitmap.close?.();
  let sum=0,sumSq=0,sat=0,under=0,over=0,gray=[];
  for(let i=0;i<data.length;i+=4){
    const r=data[i],g=data[i+1],b=data[i+2];
    const y=.2126*r+.7152*g+.0722*b;sum+=y;sumSq+=y*y;
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b);sat+=(mx===0?0:(mx-mn)/mx);
    if(y<18)under++;if(y>238)over++;gray.push(y);
  }
  const n=gray.length,brightness=sum/n,variance=Math.max(0,sumSq/n-brightness*brightness),contrast=Math.sqrt(variance);
  let lapSum=0,lapSq=0,count=0;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x,v=4*gray[i]-gray[i-1]-gray[i+1]-gray[i-w]-gray[i+w];lapSum+=v;lapSq+=v*v;count++;
  }
  const sharp=Math.sqrt(Math.max(0,lapSq/count-(lapSum/count)**2));
  const exposureScore=Math.max(0,Math.min(100,100-Math.abs(brightness-128)*.78));
  let recommendation;
  if(brightness<75)recommendation="La imagen parece oscura. Probá buscar una fuente de luz suave o aumentar la exposición al editar.";
  else if(brightness>190)recommendation="La imagen parece muy luminosa. Revisá las zonas claras y reducí el brillo si perdieron detalle.";
  else if(under/n>.22)recommendation="Hay muchas sombras profundas. Intentá orientar el sujeto hacia una luz más uniforme.";
  else if(over/n>.18)recommendation="Hay varias zonas muy claras. Evitá apuntar directamente a fuentes intensas de luz.";
  else if(contrast<38)recommendation="La escena tiene poco contraste. Podés probar un ajuste moderado de contraste o cambiar el ángulo de luz.";
  else if(sharp<13)recommendation="Los bordes se ven poco definidos. Mantené el teléfono estable y tocá para enfocar antes de capturar.";
  else recommendation="La exposición general parece equilibrada. Probá encuadrar el sujeto cerca de uno de los tercios para darle más intención a la composición.";
  return {brightness:Math.round(brightness),contrastLabel:contrast<35?"Bajo":contrast>75?"Alto":"Medio",saturationLabel:sat/n<.18?"Suave":sat/n>.48?"Intensa":"Media",sharpnessLabel:sharp<13?"Baja":sharp>45?"Alta":"Media",exposureScore:Math.round(exposureScore),exposureLabel:exposureScore>75?"Equilibrada":exposureScore>48?"Revisar":"Desbalanceada",recommendation};
}