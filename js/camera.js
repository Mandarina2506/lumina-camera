export class CameraController{
  constructor(video,canvas){this.video=video;this.canvas=canvas;this.stream=null;}
  async start(){
    if(!navigator.mediaDevices?.getUserMedia)throw new Error("Este navegador no permite acceder a la cámara. Abrí LUMINA mediante HTTPS o localhost.");
    this.stop();
    this.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}},audio:false});
    this.video.srcObject=this.stream;await this.video.play();
  }
  capture(){
    if(!this.video.videoWidth)return null;
    this.canvas.width=this.video.videoWidth;this.canvas.height=this.video.videoHeight;
    const ctx=this.canvas.getContext("2d");ctx.drawImage(this.video,0,0,this.canvas.width,this.canvas.height);
    return new Promise(resolve=>this.canvas.toBlob(resolve,"image/jpeg",.94));
  }
  stop(){this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;}
}