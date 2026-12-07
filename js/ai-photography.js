// Recomendaciones locales basadas en la clasificación de escena y métricas técnicas.
// No hay generación remota ni copia de los modelos/estilos propietarios de DOKA.
export const PHOTOGRAPHER_PROFILES = {
  portrait: {
    id: "portrait",
    label: "AURA · Retrato editorial",
    subtitle: "Personas, mirada y tonos naturales",
    description: "Un retrato sereno con contraste contenido, sombras abiertas y atención a la expresión.",
    signature: "Retrato editorial",
    preset: "portrait",
    advice: "Dejá aire hacia donde mira la persona y evitá cortar articulaciones en los bordes."
  },
  landscape: {
    id: "landscape",
    label: "TERRA · Paisaje natural",
    subtitle: "Profundidad, horizonte y detalle",
    description: "Color moderado, detalle definido y separación tonal entre primer plano y fondo.",
    signature: "Paisaje natural",
    preset: "landscape",
    advice: "Mantené el horizonte nivelado y buscá un primer plano que aporte profundidad."
  }
};

const FRAMING_RECIPES = {
  portrait: {
    balanced: { label: "Encuadre medio", zoom: 1.1, advice: "Ubicá los ojos cerca del tercio superior y conservá aire alrededor del rostro." },
    close: { label: "Retrato cercano", zoom: 1.24, advice: "Acercá el rostro sin cortar barbilla, frente ni articulaciones." },
    environmental: { label: "Retrato ambiental", zoom: 1.0, advice: "Incluí parte del entorno para dar contexto y dejá espacio hacia la mirada." }
  },
  landscape: {
    balanced: { label: "Encuadre equilibrado", zoom: 1.05, advice: "Separá visualmente primer plano, plano medio y fondo." },
    wide: { label: "Encuadre amplio", zoom: 1.0, advice: "Conservá espacio alrededor de la escena y vigilá que el horizonte quede nivelado." },
    detail: { label: "Detalle de paisaje", zoom: 1.2, advice: "Elegí un elemento dominante y evitá que compita con demasiados detalles." }
  }
};

const LOOK_RECIPES = {
  auto: { label: "Firma del fotógrafo", preset: null },
  natural: { label: "Natural", preset: "natural" },
  film: { label: "Película cálida", preset: "warm" },
  cinema: { label: "Cinemático", preset: "cinema" },
  mono: { label: "Monocromo", preset: "mono" }
};

export function getPhotographerRecipe(profileKey = "portrait", framingKey = "balanced", lookKey = "auto") {
  const profile = PHOTOGRAPHER_PROFILES[profileKey] || PHOTOGRAPHER_PROFILES.portrait;
  const framing = FRAMING_RECIPES[profile.id][framingKey] || FRAMING_RECIPES[profile.id].balanced;
  const look = LOOK_RECIPES[lookKey] || LOOK_RECIPES.auto;
  return {
    profile,
    framing,
    look,
    preset: look.preset || profile.preset,
    zoom: framing.zoom,
    framingLabel: framing.label,
    lookLabel: look.label,
    summary: `${profile.signature}: ${framing.label.toLowerCase()} con revelado ${look.label.toLowerCase()}.`,
    advice: framing.advice || profile.advice,
    gearNote: `${framing.label} · recorte digital ${framing.zoom.toFixed(2)}×; no cambia la lente física`
  };
}


const FILTERS = {
  natural: {
    id: "natural", label: "Natural", preset: "natural", tone: "Fiel y equilibrado",
    description: "Conserva colores moderados y un contraste limpio.",
    match: ["general", "pets", "architecture", "portrait", "landscape", "food"]
  },
  portrait: {
    id: "portrait", label: "Retrato suave", preset: "portrait", tone: "Pieles suaves",
    description: "Suaviza el contraste y levanta sombras sin exagerar la saturación.",
    match: ["portrait", "pets"]
  },
  landscape: {
    id: "landscape", label: "Paisaje profundo", preset: "landscape", tone: "Detalle natural",
    description: "Realza moderadamente el color y la separación entre planos.",
    match: ["landscape"]
  },
  food: {
    id: "food", label: "Comida fresca", preset: "food", tone: "Color apetecible",
    description: "Refuerza ligeramente la calidez y la saturación sin convertir la foto en un anuncio fluorescente.",
    match: ["food"]
  },
  urban: {
    id: "urban", label: "Urbano limpio", preset: "urban", tone: "Líneas y contraste",
    description: "Contraste más marcado y saturación contenida para arquitectura y ciudad.",
    match: ["architecture"]
  },
  warm: {
    id: "warm", label: "Película cálida", preset: "warm", tone: "Cálido y suave",
    description: "Una temperatura algo más cálida y altas luces controladas.",
    match: ["portrait", "pets", "food", "general"]
  },
  cinema: {
    id: "cinema", label: "Cinemático", preset: "cinema", tone: "Contraste dramático",
    description: "Sombras más profundas, saturación contenida y viñeta discreta.",
    match: ["landscape", "architecture", "general"]
  },
  mono: {
    id: "mono", label: "Monocromo", preset: "mono", tone: "Blanco y negro",
    description: "Da prioridad a las formas, las líneas y la luz.",
    match: ["architecture", "landscape", "portrait", "general"]
  }
};

export function getFilterRecommendations(sceneKey = "general", analysis = {}) {
  const brightness = Number(analysis.brightness ?? 128);
  const highlights = Number(analysis.lighting?.highlights ?? 0);
  const shadows = Number(analysis.lighting?.shadows ?? 0);
  const candidates = Object.values(FILTERS).map(filter => {
    let score = filter.match.includes(sceneKey) ? 5 : 1;
    if (sceneKey === "portrait" && filter.id === "portrait") score += 2;
    if (sceneKey === "landscape" && filter.id === "landscape") score += 2;
    if (sceneKey === "food" && filter.id === "food") score += 3;
    if (sceneKey === "architecture" && filter.id === "urban") score += 3;
    if (brightness < 82 && ["portrait", "warm", "natural"].includes(filter.id)) score += 1;
    if (highlights > 30 && ["cinema", "urban", "mono"].includes(filter.id)) score += 1;
    if (shadows > 30 && ["natural", "portrait", "landscape"].includes(filter.id)) score += 1;
    return { ...filter, score };
  }).sort((a, b) => b.score - a.score);

  const unique = [];
  for (const item of candidates) {
    if (!unique.some(entry => entry.preset === item.preset)) unique.push(item);
    if (unique.length === 3) break;
  }
  return unique;
}
