// Recomendaciones locales basadas en la clasificación de escena y métricas técnicas.
// No hay generación remota ni copia de los modelos/estilos propietarios de DOKA.
export const PHOTOGRAPHER_PROFILES = {
  portrait: {
    id: "portrait",
    label: "Retrato",
    subtitle: "Prioriza personas, mirada y tonos de piel",
    description: "Un revelado suave, contraste moderado y una guía de encuadre que deja espacio alrededor del rostro.",
    preset: "portrait",
    advice: "Mantené los ojos cerca del tercio superior y dejá espacio hacia donde mira la persona."
  },
  landscape: {
    id: "landscape",
    label: "Paisaje",
    subtitle: "Profundidad, cielo y detalle natural",
    description: "Un look con detalle y color contenido, pensado para escenas amplias y capas de profundidad.",
    preset: "landscape",
    advice: "Elegí un primer plano, cuidá la línea del horizonte y evitá que el cielo ocupe todo el encuadre."
  }
};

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
