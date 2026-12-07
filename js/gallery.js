const DB_NAME="lumina-local-db",STORE="photos";
function openDB(){return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB_NAME,1);
  req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:"id",autoIncrement:true});
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
});}
export class Gallery{
  constructor(grid,empty,count){this.grid=grid;this.empty=empty;this.count=count;this.objectUrls=[];}
  async add(blob){
    const db=await openDB();
    await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).add({blob,created:Date.now()});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
    db.close();await this.refresh();
  }
  async all(){
    const db=await openDB();
    const rows=await new Promise((resolve,reject)=>{const request=db.transaction(STORE).objectStore(STORE).getAll();request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    db.close();return rows;
  }
  async refresh(){
    const rows=await this.all();this.objectUrls.forEach(URL.revokeObjectURL);this.objectUrls=[];
    this.grid.replaceChildren();this.count.textContent=rows.length;this.empty.hidden=rows.length>0;
    rows.reverse().forEach(row=>{
      const card=document.createElement("article");card.className="gallery-item";
      const img=document.createElement("img");img.src=URL.createObjectURL(row.blob);this.objectUrls.push(img.src);img.alt="Fotografía guardada";
      const meta=document.createElement("div"),date=document.createElement("span"),del=document.createElement("button");
      date.textContent=new Date(row.created).toLocaleDateString("es-AR");del.textContent="Eliminar";del.addEventListener("click",()=>this.remove(row.id));
      meta.append(date,del);card.append(img,meta);this.grid.append(card);
    });
  }
  async remove(id){
    const db=await openDB();await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
    db.close();await this.refresh();
  }
  async clear(){
    const db=await openDB();await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).clear();tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
    db.close();await this.refresh();
  }
}
