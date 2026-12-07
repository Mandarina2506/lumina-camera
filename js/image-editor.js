const IDENTITY_CURVE=[[0,0],[.33,.33],[.66,.66],[1,1]];
const DEFAULT_VALUES={brightness:100,contrast:100,saturation:100,warmth:0,tint:0,shadows:0,highlights:0,vignette:0,sharpness:0};

function curveLut(points){
  const sorted=points.slice().sort((a,b)=>a[0]-b[0]);
  const lut=new Uint8ClampedArray(256);
  for(let i=0;i<256;i++){
    const x=i/255;let left=sorted[0],right=sorted[sorted.length-1];
    for(let p=0;p<sorted.length-1;p++){if(x>=sorted[p][0]&&x<=sorted[p+1][0]){left=sorted[p];right=sorted[p+1];break;}}
    const span=Math.max(.0001,right[0]-left[0]);
    const t=Math.max(0,Math.min(1,(x-left[0])/span));
    lut[i]=Math.round(Math.max(0,Math.min(1,left[1]+(right[1]-left[1])*t))*255);
  }
  return lut;
}

export class PhotoEditor{
  constructor(canvas){
    this.img=canvas;this.canvas=document.createElement("canvas");this.original=null;
    this.values={...DEFAULT_VALUES};
    this.curves={master:IDENTITY_CURVE.map(p=>[...p]),red:IDENTITY_CURVE.map(p=>[...p]),green:IDENTITY_CURVE.map(p=>[...p]),blue:IDENTITY_CURVE.map(p=>[...p])};
    this.presets={
      natural:{brightness:100,contrast:104,saturation:105,warmth:0,tint:0,shadows:5,highlights:-3,vignette:0,sharpness:8},
      warm:{brightness:103,contrast:105,saturation:112,warmth:18,tint:3,shadows:8,highlights:-8,vignette:10,sharpness:10},
      cinema:{brightness:96,contrast:119,saturation:86,warmth:7,tint:0,shadows:-12,highlights:-18,vignette:25,sharpness:12},
      mono:{brightness:100,contrast:112,saturation:0,warmth:0,tint:0,shadows:0,highlights:-5,vignette:12,sharpness:12},
      soft:{brightness:106,contrast:88,saturation:92,warmth:8,tint:2,shadows:18,highlights:-12,vignette:0,sharpness:0},
      portrait:{brightness:104,contrast:96,saturation:96,warmth:5,tint:2,shadows:16,highlights:-14,vignette:4,sharpness:5},
      landscape:{brightness:102,contrast:110,saturation:108,warmth:2,tint:0,shadows:8,highlights:-12,vignette:8,sharpness:16},
      food:{brightness:103,contrast:105,saturation:116,warmth:9,tint:1,shadows:8,highlights:-8,vignette:0,sharpness:12},
      urban:{brightness:99,contrast:118,saturation:88,warmth:-2,tint:0,shadows:-7,highlights:-13,vignette:8,sharpness:16}
    };
    this.curveCanvas=document.getElementById("tone-curve");this.curveChannel=document.getElementById("curve-channel");
    this.activeCurvePoint=null;this.renderFrame=null;
    this.setupCurveEditor();
  }

  async load(blob){
    this.original?.close?.();
    this.original=await createImageBitmap(blob);
    this.img.hidden=false;this.img.style.display="block";
    document.getElementById("editor-empty").hidden=true;
    document.getElementById("save-photo").disabled=false;
    this.update();
  }

  update(){
    if(!this.original)return;
    if(this.renderFrame)cancelAnimationFrame(this.renderFrame);
    this.renderFrame=requestAnimationFrame(()=>{this.renderFrame=null;this.renderToCanvas(this.img,1280);});
    this.drawCurve();
  }

  renderToCanvas(canvas,maxDimension=0){
    if(!this.original)return;
    const scale=maxDimension?Math.min(1,maxDimension/Math.max(this.original.width,this.original.height)):1;
    const width=Math.max(1,Math.round(this.original.width*scale));
    const height=Math.max(1,Math.round(this.original.height*scale));
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    const v=this.values;
    ctx.filter=`brightness(${v.brightness}%) contrast(${v.contrast}%) saturate(${v.saturation}%)`;
    ctx.drawImage(this.original,0,0,width,height);ctx.filter="none";

    const image=ctx.getImageData(0,0,width,height),pixels=image.data;
    const master=curveLut(this.curves.master),redCurve=curveLut(this.curves.red),greenCurve=curveLut(this.curves.green),blueCurve=curveLut(this.curves.blue);
    const temp=v.warmth*.52,tint=v.tint*.48,shadow=v.shadows*.82,highlight=v.highlights*.82;
    for(let i=0;i<pixels.length;i+=4){
      let r=pixels[i]+temp+tint*.65;
      let g=pixels[i+1]-tint;
      let b=pixels[i+2]-temp+tint*.65;
      const luminance=.2126*r+.7152*g+.0722*b;
      const normalized=Math.max(0,Math.min(1,luminance/255));
      const shadowWeight=(1-normalized)*(1-normalized);
      const highlightWeight=normalized*normalized;
      const tonal=shadow*shadowWeight+highlight*highlightWeight;
      r+=tonal;g+=tonal;b+=tonal;
      r=master[Math.max(0,Math.min(255,Math.round(r)))];
      g=master[Math.max(0,Math.min(255,Math.round(g)))];
      b=master[Math.max(0,Math.min(255,Math.round(b)))];
      pixels[i]=redCurve[Math.max(0,Math.min(255,Math.round(r)))];
      pixels[i+1]=greenCurve[Math.max(0,Math.min(255,Math.round(g)))];
      pixels[i+2]=blueCurve[Math.max(0,Math.min(255,Math.round(b)))];
    }
    ctx.putImageData(image,0,0);

    if(v.sharpness>0&&width>2&&height>2){
      const current=ctx.getImageData(0,0,width,height),src=new Uint8ClampedArray(current.data),dest=current.data;
      const amount=v.sharpness/100;
      for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
        const i=(y*width+x)*4;
        for(let channel=0;channel<3;channel++){
          const avg=(src[i-4+channel]+src[i+4+channel]+src[i-width*4+channel]+src[i+width*4+channel])/4;
          dest[i+channel]=Math.max(0,Math.min(255,src[i+channel]+(src[i+channel]-avg)*amount*1.8));
        }
      }
      ctx.putImageData(current,0,0);
    }

    if(v.vignette>0){
      const radius=Math.hypot(width/2,height/2);
      const gradient=ctx.createRadialGradient(width/2,height/2,Math.min(width,height)*.2,width/2,height/2,radius);
      gradient.addColorStop(0,"rgba(0,0,0,0)");
      gradient.addColorStop(.58,"rgba(0,0,0,0)");
      gradient.addColorStop(1,`rgba(0,0,0,${(v.vignette/100)*.72})`);
      ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);
    }
  }

  reset(){
    this.values={...DEFAULT_VALUES};
    Object.keys(this.curves).forEach(key=>{this.curves[key]=IDENTITY_CURVE.map(p=>[...p]);});
    this.update();
  }

  applyPreset(name){Object.assign(this.values,this.presets[name]||{});this.update();}

  setupCurveEditor(){
    if(!this.curveCanvas)return;
    const pointFromEvent=(event)=>{
      const rect=this.curveCanvas.getBoundingClientRect(),pad=26;
      const canvasX=(event.clientX-rect.left)/rect.width*this.curveCanvas.width;
      const canvasY=(event.clientY-rect.top)/rect.height*this.curveCanvas.height;
      return {
        x:Math.max(0,Math.min(1,(canvasX-pad)/(this.curveCanvas.width-pad*2))),
        y:Math.max(0,Math.min(1,(canvasY-pad)/(this.curveCanvas.height-pad*2)))
      };
    };
    this.curveCanvas.addEventListener("pointerdown",event=>{
      const point=pointFromEvent(event),curve=this.curves[this.curveChannel.value];
      const candidates=[1,2].map(index=>({index,distance:Math.hypot(point.x-curve[index][0],point.y-(1-curve[index][1]))}));
      candidates.sort((a,b)=>a.distance-b.distance);
      if(candidates[0].distance>.12)return;
      this.activeCurvePoint=candidates[0].index;this.curveCanvas.setPointerCapture(event.pointerId);
    });
    this.curveCanvas.addEventListener("pointermove",event=>{
      if(this.activeCurvePoint===null)return;
      const point=pointFromEvent(event),curve=this.curves[this.curveChannel.value],index=this.activeCurvePoint;
      const minX=curve[index-1][0]+.07,maxX=curve[index+1][0]-.07;
      curve[index][0]=Math.max(minX,Math.min(maxX,point.x));
      curve[index][1]=Math.max(0,Math.min(1,1-point.y));
      this.update();
    });
    const finish=()=>{this.activeCurvePoint=null;};
    this.curveCanvas.addEventListener("pointerup",finish);
    this.curveCanvas.addEventListener("pointercancel",finish);
    this.curveChannel?.addEventListener("change",()=>this.drawCurve());
    this.drawCurve();
  }

  drawCurve(){
    if(!this.curveCanvas)return;
    const canvas=this.curveCanvas,ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height,pad=26;
    ctx.clearRect(0,0,w,h);ctx.fillStyle="#111720";ctx.fillRect(0,0,w,h);
    ctx.strokeStyle="#303b49";ctx.lineWidth=1;
    for(let i=0;i<=4;i++){
      const x=pad+(w-pad*2)*i/4,y=pad+(h-pad*2)*i/4;
      ctx.beginPath();ctx.moveTo(x,pad);ctx.lineTo(x,h-pad);ctx.stroke();
      ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(w-pad,y);ctx.stroke();
    }
    const channel=this.curveChannel?.value||"master",curve=this.curves[channel];
    const colors={master:"#e5c69d",red:"#ef7777",green:"#88d6a0",blue:"#86b9ed"};
    const coords=curve.map(([x,y])=>[pad+x*(w-pad*2),h-pad-y*(h-pad*2)]);
    ctx.beginPath();ctx.moveTo(...coords[0]);
    for(let i=1;i<coords.length;i++)ctx.lineTo(...coords[i]);
    ctx.strokeStyle=colors[channel];ctx.lineWidth=3;ctx.stroke();
    coords.forEach((point,index)=>{ctx.beginPath();ctx.arc(point[0],point[1],index===0||index===3?4:7,0,Math.PI*2);ctx.fillStyle=colors[channel];ctx.fill();ctx.strokeStyle="#111720";ctx.lineWidth=2;ctx.stroke();});
    ctx.fillStyle="#8793a3";ctx.font="10px Arial";ctx.fillText("SALIDA",6,13);ctx.fillText("ENTRADA",w-58,h-6);
  }

  resetCurve(){
    const channel=this.curveChannel?.value||"master";
    this.curves[channel]=IDENTITY_CURVE.map(p=>[...p]);this.update();
  }

  async exportBlob(){
    if(!this.original)throw new Error("No hay una imagen cargada");
    this.renderToCanvas(this.canvas,0);
    return new Promise((resolve,reject)=>this.canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("No se pudo exportar la imagen")),"image/jpeg",.94));
  }
}
