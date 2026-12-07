// MobileNet se ejecuta dentro del navegador. Los archivos del runtime y del modelo
// se descargan desde repositorios públicos; las fotografías nunca se envían.
const TFJS_URL="https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
const MOBILENET_URL="https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js";
let modelPromise=null;
let scriptPromises=new Map();

function loadScript(src){
  if(scriptPromises.has(src))return scriptPromises.get(src);
  const promise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");script.src=src;script.async=true;script.crossOrigin="anonymous";
    script.onload=resolve;script.onerror=()=>{scriptPromises.delete(src);reject(new Error("No se pudo descargar el runtime de IA."));};
    document.head.append(script);
  });
  scriptPromises.set(src,promise);
  return promise;
}

async function getModel(onStatus){
  if(!modelPromise){
    modelPromise=(async()=>{
      onStatus?.("Preparando motor de IA local…");
      await loadScript(TFJS_URL);
      await loadScript(MOBILENET_URL);
      if(!window.tf||!window.mobilenet)throw new Error("El motor de clasificación no está disponible.");
      let backendReady=false;
      try{backendReady=await window.tf.setBackend("webgl");}catch{}
      if(!backendReady){try{await window.tf.setBackend("cpu");}catch{}}
      await window.tf.ready();
      onStatus?.("Descargando el modelo neuronal (solo la primera vez)…");
      return window.mobilenet.load({version:2,alpha:.5});
    })().catch(error=>{modelPromise=null;throw error;});
  }
  return modelPromise;
}

const CATEGORY_RULES=[
  {key:"landscape",label:"Paisaje",icon:"⌁",pattern:/mountain|alp|valley|volcano|cliff|seashore|lakeside|promontory|sandbar|geyser|coral reef|waterfall|rapids|coast|beach|ocean|desert|forest|meadow|park|iceberg|snowfield|lakeshore|dam|geyser|acorn|tree|pine|conifer|canyon|island/},
  {key:"architecture",label:"Arquitectura",icon:"▥",pattern:/church|mosque|temple|castle|palace|monastery|dome|bell cote|skyscraper|building|library|theater|cinema|bridge|fountain|lighthouse|boathouse|barn|tower|greenhouse|prison|dock|pier|patio|streetcar|thatch|tile roof|minaret|vault/},
  {key:"food",label:"Comida",icon:"◌",pattern:/pizza|cheeseburger|hamburger|hotdog|hot dog|burrito|guacamole|ice cream|espresso|coffee|plate|bowl|potpie|spaghetti|carbonara|meat loaf|sushi|bagel|pretzel|banana|orange|lemon|pineapple|strawberry|pomegranate|cucumber|bell pepper|broccoli|cauliflower|cabbage|zucchini|mushroom|trifle|chocolate sauce|cake|cupcake|waffle|pancake|sandwich|menu|dining table|burrito|head cabbage|granny smith/},
  {key:"pets",label:"Mascotas y animales",icon:"♧",pattern:/dog|cat|puppy|kitten|retriever|terrier|spaniel|poodle|shepherd|husky|bulldog|beagle|chihuahua|collie|boxer|doberman|mastiff|pug|corgi|tabby|siamese|persian cat|egyptian cat|tiger cat|lynx|fox|rabbit|hamster|guinea pig|parrot|cockatoo|goldfish|turtle|tortoise|labrador|rottweiler|shih.tzu|pomeranian|weasel|ferret|bird|macaw|zebra|elephant|lion|tiger|bear|monkey|squirrel|wolf|deer|horse/},
  {key:"portrait",label:"Retrato",icon:"◉",pattern:/bride|groom|person|face|head|boy|girl|man|woman|people|swimmer|scuba diver|athlete|ballplayer|baseball player|football player|soccer player|ski mask|military uniform|academic gown|suit|beekeeper|barber|hairdresser|wig|abaya|chain mail|lab coat|jersey|sweatshirt|person|human/}
];
function classifyCategory(className){
  const name=String(className||"").toLowerCase();
  return CATEGORY_RULES.find(rule=>rule.pattern.test(name))||null;
}

export async function classifyScene(blob,onStatus=()=>{}){
  const model=await getModel(onStatus);
  onStatus("Reconociendo elementos de la imagen…");
  const bitmap=await createImageBitmap(blob);
  const canvas=document.createElement("canvas");
  const scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height));
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close?.();
  const predictions=await model.classify(canvas,5);
  const categorized=predictions.map(item=>({...item,category:classifyCategory(item.className)})).filter(item=>item.category);
  const best=categorized.sort((a,b)=>b.probability-a.probability)[0];
  const top=predictions[0];
  if(!best||best.probability<.08){
    return {key:"general",label:"Escena no concluyente",icon:"◇",className:top?.className||"Sin etiqueta",confidence:top?.probability||0,note:"El modelo encontró elementos, pero no hay evidencia suficiente para asignar una de las cinco escenas." ,alternatives:predictions};
  }
  const notes={
    landscape:"El modelo encontró indicios visuales asociados con un paisaje. Revisá el horizonte y dejá aire en la dirección de la vista.",
    architecture:"El modelo detectó elementos asociados con arquitectura. Revisá verticales, simetría y convergencia de líneas.",
    food:"El modelo detectó elementos asociados con comida. Buscá luz lateral suave y evitá que el plato quede demasiado pegado al borde.",
    pets:"El modelo detectó un animal. Enfocá los ojos y dejá espacio hacia la dirección de la mirada o el movimiento.",
    portrait:"El modelo encontró indicios asociados con una persona. Priorizá el enfoque en los ojos y cuidá el fondo."
  };
  return {key:best.category.key,label:best.category.label,icon:best.category.icon,className:best.className,confidence:best.probability,note:notes[best.category.key],alternatives:predictions};
}
