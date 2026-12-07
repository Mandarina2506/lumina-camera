const STORAGE_KEY="lumina-analysis-history-v1";
export class AnalysisHistory{
  constructor(container){this.container=container;}
  read(){
    try{const value=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");return Array.isArray(value)?value:[];}
    catch{return [];}
  }
  add(result){
    const entry={
      id:Date.now(),created:new Date().toISOString(),
      scene:result.scene?.label||"Sin clasificar",
      score:result.evaluation?.overall??0,
      brightness:result.brightness??null,
      advice:result.recommendation||""
    };
    const items=[entry,...this.read()].slice(0,20);
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(items));}catch(error){console.warn("No se pudo guardar el historial local",error);}
    this.render();
  }
  clear(){localStorage.removeItem(STORAGE_KEY);this.render();}
  render(){
    if(!this.container)return;
    const items=this.read();this.container.replaceChildren();
    if(!items.length){const empty=document.createElement("span");empty.className="history-empty";empty.textContent="Todavía no hay análisis guardados.";this.container.append(empty);return;}
    items.forEach(item=>{
      const row=document.createElement("div");row.className="history-row";
      const main=document.createElement("div");main.className="history-main";
      const scene=document.createElement("strong");scene.textContent=item.scene;
      const date=document.createElement("span");date.textContent=new Date(item.created).toLocaleString("es-AR",{dateStyle:"short",timeStyle:"short"});
      main.append(scene,date);
      const score=document.createElement("b");score.textContent=`${item.score}/100`;
      row.append(main,score);this.container.append(row);
    });
  }
}
