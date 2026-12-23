/**
 * Curated historical content for Egypt, Persia, and the three Interactive Sand Monuments.
 */

export type WorldId = "egypt" | "persia";

export interface WorldExperienceData {
  id: WorldId;
  indexLabel: string;
  name: string;
  subtitle: string;
  era: string;
  coordinates: string;
  leadQuote: string;
  summary: string[];
  artifacts: Array<{
    label: string;
    value: string;
  }>;
  primaryImage: string;
  secondaryImage: string;
  secondaryCaption: string;
  accentTone: string;
}

export const WORLD_EXPERIENCES: Record<WorldId, WorldExperienceData> = {
  egypt: {
    id: "egypt",
    indexLabel: "WORLD  01 / 02",
    name: "EGYPT",
    subtitle: "The Giza Plateau",
    era: "c. 2589 – 2504 BCE · Fourth Dynasty",
    coordinates: "29°58′45″ N  ·  31°08′03″ E",
    leadQuote:
      "Carved from living limestone and aligned with the circumpolar stars, Giza endured as a solar horizon sculpted in stone.",
    summary: [
      "Rising across the desert escarpment overlooking the ancient Nile floodplain, the Giza Necropolis unites the Great Pyramids of Khufu, Khafre, and Menkaure with the monolithic limestone guardian known as the Great Sphinx.",
      "Engineered to within fractions of a degree of true cardinal north, more than two million dressed limestone and Aswan granite blocks once gleamed beneath polished white Tura casing stones—catching the rising desert sun like molten amber.",
    ],
    artifacts: [
      { label: "Monumental Height", value: "146.6 m Original Apex" },
      { label: "Stone Masonry", value: "2.3 Million Dressed Blocks" },
      { label: "Solar Guardian", value: "73 m Monolithic Limestone Sphinx" },
      { label: "Cardinal Precision", value: "3′ 38″ Arc From True North" },
    ],
    primaryImage: "/assets/world-egypt-sphinx.png",
    secondaryImage: "/assets/painting-nile.jpg",
    secondaryCaption: "The Nile Floodplain & Hypostyle Sanctuary at Dusk",
    accentTone: "#d8a85e",
  },
  persia: {
    id: "persia",
    indexLabel: "WORLD  02 / 02",
    name: "PERSIA",
    subtitle: "The Gate of All Nations",
    era: "c. 518 – 465 BCE · Achaemenid Empire",
    coordinates: "29°56′04″ N  ·  52°53′29″ E",
    leadQuote:
      "Through twin winged guardians of stone walked envoys from twenty-three satrapies bearing tribute beneath the cedar roofs of Persepolis.",
    summary: [
      "Founded by Darius the Great and crowned by Xerxes I, Persepolis stood atop an immense terraced stone platform carved into the Kuh-e Rahmat mountain—a ceremonial heartland designed to stage the spring equinox festival of Nowruz.",
      "Visitors ascended the monumental double staircase directly into the Gate of All Nations, where colossal bearded Lamassu bulls watched over inscriptions carved in Old Persian, Elamite, and Babylonian cuneiform, leading onward to the towering double-bull colonnade of the Apadana Palace.",
    ],
    artifacts: [
      { label: "Royal Founder", value: "Darius I & Xerxes I" },
      { label: "Terrace Area", value: "125,000 m² Limestone Platform" },
      { label: "Apadana Columns", value: "72 Fluted Stone Pillars · 19 m Tall" },
      { label: "Trilingual Script", value: "Old Persian · Elamite · Babylonian" },
    ],
    primaryImage: "/assets/world-persia-gate.png",
    secondaryImage: "/assets/world-persia-apadana.png",
    secondaryCaption: "The Apadana Royal Colonnade & Bas-Relief Procession",
    accentTone: "#c4b072",
  },
};

export interface MonumentSlide {
  index: number;
  code: string;
  selector: string;
  title: string;
  era: string;
  ambientWarmth: string;
}

export const MONUMENT_SLIDES: MonumentSlide[] = [
  {
    index: 0,
    code: "01 / 03",
    selector: "GIZA",
    title: "The Pyramids of Giza",
    era: "c. 2560 BCE",
    ambientWarmth: "rgba(232, 182, 108, 0.34)",
  },
  {
    index: 1,
    code: "02 / 03",
    selector: "PERSEPOLIS",
    title: "Persepolis",
    era: "c. 518 BCE",
    ambientWarmth: "rgba(214, 178, 108, 0.32)",
  },
  {
    index: 2,
    code: "03 / 03",
    selector: "ROME",
    title: "The Colosseum",
    era: "80 CE",
    ambientWarmth: "rgba(224, 174, 114, 0.30)",
  },
];
