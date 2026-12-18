import { normalizeBrazilianPhone } from "@/lib/message-templates";
import { getNicheById, isExcludedBusiness, normalizeNicheId } from "@/lib/niches";
import { classifyInitialSiteStatus, computeLeadScore } from "@/lib/places-scanner";
import type { NicheId, SiteStatus } from "@/lib/types";

export type CsvImportLead = {
  name: string;
  niche: NicheId;
  city: string;
  neighborhood: string;
  address: string;
  phone: string;
  whatsappDigits: string;
  websiteUrl: string;
  instagramHandle: string;
  facebookUrl: string;
  notes: string;
  siteStatus: SiteStatus;
  score: number;
  estimatedValueBrl: number;
};

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  result.push(current.trim());
  return result;
}

export function parseCsvLeads(
  csvText: string,
  defaults: { niche: NicheId; city: string },
): { leads: CsvImportLead[]; skippedExcluded: number } {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return { leads: [], skippedExcluded: 0 };

  const headerLine = lines[0] ?? "";
  const delimiter = headerLine.includes(";") ? ";" : ",";
  const firstCols = splitCsvLine(headerLine, delimiter).map((col) => col.toLowerCase());
  const hasHeader = firstCols.some((col) =>
    ["name", "nome", "empresa", "estabelecimento", "telefone", "phone", "whatsapp", "site", "website"].includes(col),
  );

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const indexOf = (aliases: string[], fallbackIndex: number) => {
    if (!hasHeader) return fallbackIndex;
    const found = firstCols.findIndex((col) => aliases.includes(col));
    return found >= 0 ? found : -1;
  };

  const nameIdx = indexOf(["name", "nome", "empresa", "estabelecimento"], 0);
  const phoneIdx = indexOf(["phone", "telefone", "whatsapp", "celular"], 1);
  const siteIdx = indexOf(["website", "site", "url", "websiteurl"], 2);
  const nicheIdx = indexOf(["niche", "nicho", "servico", "serviço", "categoria"], 3);
  const neighborhoodIdx = indexOf(["neighborhood", "bairro"], 4);
  const cityIdx = indexOf(["city", "cidade"], 5);
  const instagramIdx = indexOf(["instagram", "insta", "instagramhandle"], 6);
  const facebookIdx = indexOf(["facebook", "facebookurl"], 7);
  const notesIdx = indexOf(["notes", "notas", "observacoes", "observações"], 8);

  const leads: CsvImportLead[] = [];
  let skippedExcluded = 0;

  for (const line of dataLines) {
    const cols = splitCsvLine(line, delimiter);
    const get = (idx: number) => (idx >= 0 ? (cols[idx] ?? "").trim() : "");
    const name = get(nameIdx);
    if (!name) continue;
    if (isExcludedBusiness(name)) {
      skippedExcluded += 1;
      continue;
    }
    const phone = get(phoneIdx);
    const whatsappDigits = normalizeBrazilianPhone(phone);
    const websiteUrl = get(siteIdx);
    const niche = get(nicheIdx) ? normalizeNicheId(get(nicheIdx)) : defaults.niche;
    const nicheDef = getNicheById(niche);
    const city = get(cityIdx) || defaults.city || "João Pessoa";
    const neighborhood = get(neighborhoodIdx);
    const rawIg = get(instagramIdx);
    const instagramHandle = rawIg
      ? rawIg.startsWith("@") || rawIg.startsWith("http")
        ? rawIg
        : `@${rawIg}`
      : "";
    const facebookUrl = get(facebookIdx);
    const notes = get(notesIdx);
    const siteStatus = classifyInitialSiteStatus(websiteUrl);
    const score = computeLeadScore({
      siteStatus,
      googleRating: null,
      googleReviewCount: null,
      whatsappDigits,
    });

    leads.push({
      name,
      niche,
      city,
      neighborhood,
      address: [neighborhood, city].filter(Boolean).join(" · "),
      phone,
      whatsappDigits,
      websiteUrl,
      instagramHandle,
      facebookUrl,
      notes,
      siteStatus,
      score,
      estimatedValueBrl: nicheDef.defaultPackageBrl,
    });
  }

  return { leads, skippedExcluded };
}
