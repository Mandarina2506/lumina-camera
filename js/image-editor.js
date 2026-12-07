export class PhotoEditor{
  constructor(img){this.img=img;this.canvas=document.createElement("canvas");this.values={brightness:100,contrast:100,saturation:100,warmth:0,sharpness:0};this.original=null;this.presets={natural:{brightness:100,contrast:104,saturation:105,warmth:0,sharpness:0},warm:{brightness:103,contrast:105,saturation:112,warmth:18,sharpness:5},cinema:{brightness:94,contrast:119,saturation:86,warmth:7,sharpness:8},mono:{brightness:100,contrast:112,saturation:0,warmth:0,sharpness:8},soft:{brightness:106,contrast:88,saturation:92,warmth:8,sharpness:0}};}
  async load(blob){this.original=await createImageBitmap(blob);this.img.src=URL.createObjectURL(blob);this.img.hidden=false;document.getElementById("editor-empty").hidden=true;document.getElementById("save-photo").disabled=false;this.update();}
  update(){if(!this.original)return;const v=this.values;this.img.style.filter=`brightness(${v.brightness}%) contrast(${v.contrast}%) saturate(${v.saturation}%) sepia(${Math.max(0,v.warmth)/100}) hue-rotate(${Math.min(0,v.warmth)*.5}deg)`;}
  reset(){this.values={brightness:100,contrast:100,saturation:100,warmth:0,sharpness:0};Object.entries(this.values).forEach(([k,v])=>{const el=document.getElementById(k);el.value=v;document.getElementById(`${k}-output`).textContent=k==="warmth"||k==="sharpness"?v:`${v}%`;});this.update();}
  applyPreset(name){Object.assign(this.values,this.presets[name]||{});this.update();}
  async exportBlob(){
    if(!this.original)throw new Error("No image");
    const c=this.canvas,ctx=c.getContext("2d");c.width=this.original.width;c.height=this.original.height;
    const v=this.values;ctx.filter=`brightness(${v.brightness}%) contrast(${v.contrast}%) saturate(${v.saturation}%) sepia(${Math.max(0,v.warmth)/100}) hue-rotate(${Math.min(0,v.warmth)*.5}deg)`;
    ctx.drawImage(this.original,0,0);ctx.filter="none";
    if(v.sharpness>0){const amount=v.sharpness/100;const image=ctx.getImageData(0,0,c.width,c.height);const src=new Uint8ClampedArray(image.data),d=image.data;for(let y=1;y<c.height-1;y++)for(let x=1;x<c.width-1;x++){const i=(y*c.width+x)*4;for(let ch=0;ch<3;ch++){const avg=(src[i-4+ch]+src[i+4+ch]+src[i-c.width*4+ch]+src[i+c.width*4+ch])/4;d[i+ch]=Math.max(0,Math.min(255,src[i+ch]+(src[i+ch]-avg)*amount*1.8));}}ctx.putImageData(image,0,0);}
    return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error("Export failed")),"image/jpeg",.94));
  }
}