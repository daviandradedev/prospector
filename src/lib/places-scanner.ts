import { normalizeBrazilianPhone } from "@/lib/message-templates";
import { getNicheById, isExcludedBusiness } from "@/lib/niches";
import { isSocialOnlyUrl } from "@/lib/site-auditor";
import type { NicheId, SiteStatus } from "@/lib/types";

export type ScannedLeadCandidate = {
  googlePlaceId: string;
  name: string;
  niche: NicheId;
  city: string;
  neighborhood: string;
  address: string;
  phone: string;
  whatsappDigits: string;
  websiteUrl: string;
  googleMapsUrl: string;
  googleRating: number | null;
  googleReviewCount: number | null;
  siteStatus: SiteStatus;
  score: number;
  estimatedValueBrl: number;
  suggestedTagNames: string[];
};

export type PlacesScanPageResult = {
  candidates: ScannedLeadCandidate[];
  nextPageToken: string | null;
  textQuery: string;
};

type GooglePlaceItem = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  internationalPhoneNumber?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  rating?: number;
  userRatingCount?: number;
  types?: string[];
  primaryType?: string;
};

export function extractNeighborhoodFromAddress(address: string, city: string): string {
  const cleanAddress = address.trim();
  if (!cleanAddress) return "";

  const normalizedCity = city.trim();
  if (normalizedCity) {
    const escapedCity = normalizedCity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const cityRegex = new RegExp(`[-–—]\\s*([^,\\-–—]+?),\\s*${escapedCity}\\b`, "i");
    const cityMatch = cleanAddress.match(cityRegex);
    if (cityMatch?.[1]) {
      return cityMatch[1].trim();
    }
  }

  const genericMatch = cleanAddress.match(/[-–—]\s*([^,\-–—]{2,48}),\s*[^,\-–—]{2,48}\s*-\s*[A-Z]{2}\b/);
  if (genericMatch?.[1]) {
    return genericMatch[1].trim();
  }

  return "";
}

export function computeLeadScore(input: {
  siteStatus: SiteStatus;
  googleRating: number | null;
  googleReviewCount: number | null;
  whatsappDigits: string;
}): number {
  let score = 35;
  if (input.siteStatus === "no_site") score += 28;
  else if (input.siteStatus === "social_only") score += 30;
  else if (input.siteStatus === "agency_monthly") score += 26;
  else if (input.siteStatus === "site_outdated") score += 22;
  else score += 8;

  if (input.whatsappDigits) score += 12;

  if (typeof input.googleRating === "number") {
    if (input.googleRating >= 4.7) score += 12;
    else if (input.googleRating >= 4.3) score += 8;
    else if (input.googleRating >= 3.8) score += 4;
  }

  if (typeof input.googleReviewCount === "number") {
    if (input.googleReviewCount >= 50) score += 13;
    else if (input.googleReviewCount >= 15) score += 9;
    else if (input.googleReviewCount >= 5) score += 5;
  }

  return Math.min(100, Math.max(0, score));
}

export function classifyInitialSiteStatus(websiteUrl: string): SiteStatus {
  const trimmed = websiteUrl.trim();
  if (!trimmed) return "no_site";
  if (isSocialOnlyUrl(trimmed)) return "social_only";
  return "has_site";
}

export async function searchGooglePlacesLeads(params: {
  niche: NicheId;
  city: string;
  neighborhood: string;
  customQuery?: string;
  queryIndex?: number;
  pageToken?: string;
  maxResults?: number;
  apiKey: string;
}): Promise<PlacesScanPageResult> {
  const nicheDef = getNicheById(params.niche);
  const queryIdx = Math.max(0, Math.min(nicheDef.placesQueries.length - 1, params.queryIndex ?? 0));
  const queryBase =
    params.customQuery?.trim() || nicheDef.placesQueries[queryIdx] || nicheDef.labelPt;
  const locationParts = [params.neighborhood.trim(), params.city.trim(), "Brasil"].filter(Boolean);
  const textQuery = `${queryBase} em ${locationParts.join(", ")}`;
  const pageSize = Math.min(20, Math.max(5, params.maxResults ?? 20));

  const requestBody: Record<string, unknown> = {
    textQuery,
    languageCode: "pt-BR",
    regionCode: "BR",
    pageSize,
  };
  if (params.pageToken?.trim()) {
    requestBody.pageToken = params.pageToken.trim();
  }

  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": params.apiKey,
      "X-Goog-FieldMask": [
        "nextPageToken",
        "places.id",
        "places.displayName",
        "places.formattedAddress",
        "places.internationalPhoneNumber",
        "places.nationalPhoneNumber",
        "places.websiteUri",
        "places.googleMapsUri",
        "places.rating",
        "places.userRatingCount",
        "places.types",
        "places.primaryType",
      ].join(","),
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Google Places API failed (${response.status}): ${body.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    places?: GooglePlaceItem[];
    nextPageToken?: string;
  };
  const rawPlaces = Array.isArray(data.places) ? data.places : [];
  const results: ScannedLeadCandidate[] = [];
  const cityLabel = params.city.trim() || "João Pessoa";

  for (const place of rawPlaces) {
    const name = place.displayName?.text?.trim() ?? "";
    const id = place.id?.trim() ?? "";
    if (!name || !id) continue;

    const allTypes = [...(place.types ?? []), ...(place.primaryType ? [place.primaryType] : [])];
    if (isExcludedBusiness(name, allTypes)) continue;

    const address = place.formattedAddress?.trim() || "";
    const resolvedNeighborhood =
      params.neighborhood.trim() || extractNeighborhoodFromAddress(address, cityLabel);

    const phone = place.nationalPhoneNumber?.trim() || place.internationalPhoneNumber?.trim() || "";
    const whatsappDigits = normalizeBrazilianPhone(place.internationalPhoneNumber || phone);
    const websiteUrl = place.websiteUri?.trim() || "";
    const siteStatus = classifyInitialSiteStatus(websiteUrl);
    const googleRating = typeof place.rating === "number" ? place.rating : null;
    const googleReviewCount = typeof place.userRatingCount === "number" ? place.userRatingCount : null;
    const score = computeLeadScore({
      siteStatus,
      googleRating,
      googleReviewCount,
      whatsappDigits,
    });

    const suggestedTagNames: string[] = [];
    if (siteStatus === "no_site") suggestedTagNames.push("sem-site");
    if (siteStatus === "social_only") suggestedTagNames.push("so-redes");
    if (googleRating !== null && googleRating >= 4.5 && (googleReviewCount ?? 0) >= 15) {
      suggestedTagNames.push("nota-alta-google");
    }
    if (score >= 78) suggestedTagNames.push("lead-quente");

    results.push({
      googlePlaceId: id,
      name,
      niche: params.niche,
      city: cityLabel,
      neighborhood: resolvedNeighborhood,
      address,
      phone,
      whatsappDigits,
      websiteUrl,
      googleMapsUrl: place.googleMapsUri?.trim() || "",
      googleRating,
      googleReviewCount,
      siteStatus,
      score,
      estimatedValueBrl: nicheDef.defaultPackageBrl,
      suggestedTagNames,
    });
  }

  return {
    candidates: results.sort((a, b) => b.score - a.score),
    nextPageToken: data.nextPageToken?.trim() || null,
    textQuery,
  };
}
