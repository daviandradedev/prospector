import type { NicheId } from "@/lib/types";

export type NicheDefinition = {
  id: NicheId;
  labelPt: string;
  labelEn: string;
  defaultPackageBrl: number;
  placesQueries: readonly string[];
};

export const SERVICE_NICHES: readonly NicheDefinition[] = [
  {
    id: "estetica",
    labelPt: "Clínicas de Estética & Dermato",
    labelEn: "Aesthetic & Dermatology Clinics",
    defaultPackageBrl: 1090,
    placesQueries: ["clínica de estética", "harmonização facial", "dermatologista"],
  },
  {
    id: "dentistas",
    labelPt: "Dentistas & Odontologia",
    labelEn: "Dentists & Dental Clinics",
    defaultPackageBrl: 1090,
    placesQueries: ["clínica odontológica", "dentista implante", "ortodontista"],
  },
  {
    id: "advogados",
    labelPt: "Advogados & Escritórios",
    labelEn: "Lawyers & Law Firms",
    defaultPackageBrl: 590,
    placesQueries: ["escritório de advocacia", "advogado trabalhista", "advogado previdenciário"],
  },
  {
    id: "psicologos",
    labelPt: "Psicólogos & Terapeutas",
    labelEn: "Psychologists & Therapists",
    defaultPackageBrl: 590,
    placesQueries: ["psicólogo clínica", "consultório de psicologia", "psicanalista"],
  },
  {
    id: "fisio_nutri",
    labelPt: "Fisioterapia, Pilates & Nutrição",
    labelEn: "Physiotherapy, Pilates & Nutrition",
    defaultPackageBrl: 590,
    placesQueries: ["clínica de fisioterapia", "estúdio de pilates", "nutricionista consultório"],
  },
  {
    id: "flats_pousadas",
    labelPt: "Flats, Pousadas & Temporada",
    labelEn: "Flats, Inns & Vacation Rentals",
    defaultPackageBrl: 1090,
    placesQueries: ["flat beira mar", "pousada", "aluguel por temporada flat"],
  },
  {
    id: "arquitetura",
    labelPt: "Arquitetos & Interiores",
    labelEn: "Architects & Interior Design",
    defaultPackageBrl: 1090,
    placesQueries: ["escritório de arquitetura", "design de interiores", "engenheiro civil"],
  },
  {
    id: "contabilidade",
    labelPt: "Contabilidade & Consultoria",
    labelEn: "Accounting & Advisory",
    defaultPackageBrl: 590,
    placesQueries: ["escritório de contabilidade", "contador", "consultoria empresarial"],
  },
  {
    id: "imoveis",
    labelPt: "Corretores & Imobiliárias Boutique",
    labelEn: "Realtors & Boutique Real Estate",
    defaultPackageBrl: 1090,
    placesQueries: ["corretor de imóveis", "imobiliária alto padrão"],
  },
  {
    id: "veterinaria",
    labelPt: "Veterinários & Pet Care",
    labelEn: "Veterinarians & Pet Care",
    defaultPackageBrl: 590,
    placesQueries: ["clínica veterinária", "médico veterinário"],
  },
  {
    id: "beleza_auto",
    labelPt: "Salões, Barbearias & Estética Auto",
    labelEn: "Salons, Barbershops & Auto Detailing",
    defaultPackageBrl: 590,
    placesQueries: ["estética automotiva", "salão de beleza", "barbearia premium"],
  },
];

export const JOAO_PESSOA_NEIGHBORHOODS: readonly string[] = [
  "Manaíra",
  "Praia do Bessa",
  "Tambaú",
  "Cabo Branco",
  "Altiplano",
  "Bancários",
  "Miramar",
  "Tambauzinho",
  "Jardim Oceania",
  "Torre",
  "Centro",
];

export const EXCLUDED_PLACE_TYPES = new Set([
  "restaurant",
  "fast_food_restaurant",
  "hamburger_restaurant",
  "pizza_restaurant",
  "sandwich_shop",
  "cafe",
  "bakery",
  "meal_delivery",
  "meal_takeaway",
  "supermarket",
  "grocery_store",
  "convenience_store",
  "department_store",
  "shopping_mall",
  "clothing_store",
  "shoe_store",
  "electronics_store",
  "furniture_store",
  "gas_station",
  "pharmacy",
  "drugstore",
  "bar",
  "night_club",
  "liquor_store",
]);

const EXCLUDED_NAME_PATTERNS = [
  /\blanchonete\b/i,
  /\bhamburgueria\b/i,
  /\bpizzaria\b/i,
  /\ba[cç]a[ií]\b/i,
  /\bsupermercado\b/i,
  /\bmercadinho\b/i,
  /\bpadaria\b/i,
  /\bdelivery\b/i,
  /\bfarm[aá]cia\b/i,
  /\bdrogaria\b/i,
  /\bposto de combust/i,
  /\bshopping\b/i,
  /\bmagazine\b/i,
  /\blojas americanas\b/i,
  /\be-?commerce\b/i,
  /\batacad[aã]o\b/i,
];

export function isExcludedBusiness(name: string, placeTypes: readonly string[] = []): boolean {
  for (const placeType of placeTypes) {
    if (EXCLUDED_PLACE_TYPES.has(placeType.toLowerCase())) {
      return true;
    }
  }
  return EXCLUDED_NAME_PATTERNS.some((pattern) => pattern.test(name));
}

export function getNicheById(id: string): NicheDefinition {
  return SERVICE_NICHES.find((item) => item.id === id) ?? SERVICE_NICHES[0]!;
}

export function normalizeNicheId(raw: string | undefined): NicheId {
  const lower = (raw ?? "").trim().toLowerCase();
  const exact = SERVICE_NICHES.find((item) => item.id === lower);
  if (exact) return exact.id;
  if (lower.includes("advog") || lower.includes("jurid")) return "advogados";
  if (lower.includes("dent") || lower.includes("odont")) return "dentistas";
  if (lower.includes("estet") || lower.includes("dermat") || lower.includes("harmon")) return "estetica";
  if (lower.includes("psic") || lower.includes("terap")) return "psicologos";
  if (lower.includes("fisio") || lower.includes("pilat") || lower.includes("nutri")) return "fisio_nutri";
  if (lower.includes("flat") || lower.includes("pousad") || lower.includes("airbnb") || lower.includes("hotel")) {
    return "flats_pousadas";
  }
  if (lower.includes("arquit") || lower.includes("engen") || lower.includes("interio")) return "arquitetura";
  if (lower.includes("contab") || lower.includes("consult")) return "contabilidade";
  if (lower.includes("imov") || lower.includes("corret")) return "imoveis";
  if (lower.includes("vet") || lower.includes("pet")) return "veterinaria";
  if (lower.includes("barbe") || lower.includes("salao") || lower.includes("salão") || lower.includes("auto")) {
    return "beleza_auto";
  }
  return "estetica";
}
