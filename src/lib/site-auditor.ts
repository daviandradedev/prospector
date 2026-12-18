import type { AgencyMonthlyStatus, SiteAuditResult, SiteStatus } from "@/lib/types";

const SOCIAL_ONLY_HOSTS = [
  "instagram.com",
  "facebook.com",
  "fb.com",
  "linktr.ee",
  "beacons.ai",
  "bio.site",
  "campsite.bio",
  "linkin.bio",
  "wa.me",
  "api.whatsapp.com",
  "chat.whatsapp.com",
  "tiktok.com",
  "youtube.com",
  "youtu.be",
];

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc/i,
  /^\[?fd/i,
  /\.local$/i,
  /\.internal$/i,
];

const MONTHLY_FEE_PATTERNS = [
  /mensalidade/i,
  /planos?\s+mensa(?:l|is)/i,
  /assinatura\s+mensal/i,
  /manuten[cç][aã]o\s+mensal/i,
  /hospedagem\s+mensal/i,
  /taxa\s+mensal/i,
  /r\$\s*\d{2,4}(?:[.,]\d{2})?\s*\/\s*m[eê]s/i,
  /por\s+m[eê]s/i,
  /recorr[eê]ncia/i,
];

const NO_MONTHLY_PATTERNS = [
  /sem\s+mensalidade/i,
  /zero\s+mensalidade/i,
  /pagamento\s+[uú]nico/i,
];

const IGNORED_AGENCY_HOSTS = new Set([
  "instagram.com",
  "facebook.com",
  "wa.me",
  "whatsapp.com",
  "api.whatsapp.com",
  "google.com",
  "maps.google.com",
  "youtube.com",
  "linkedin.com",
  "tiktok.com",
  "x.com",
  "twitter.com",
  "airbnb.com",
  "airbnb.com.br",
  "booking.com",
  "policies.google.com",
  "wordpress.org",
  "w3.org",
]);

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function isSafePublicUrl(raw: string): boolean {
  try {
    const parsed = new URL(normalizeUrl(raw));
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes(".")) return false;
    return !PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(host));
  } catch {
    return false;
  }
}

export function isSocialOnlyUrl(raw: string): boolean {
  try {
    const host = new URL(normalizeUrl(raw)).hostname.toLowerCase().replace(/^www\./, "");
    return SOCIAL_ONLY_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

export function extractSocialSignals(html: string): {
  instagramHandle: string;
  facebookUrl: string;
  whatsappDigits: string;
} {
  let instagramHandle = "";
  const igMatch = html.match(/https?:\/\/(?:www\.)?instagram\.com\/([a-zA-Z0-9._]{2,30})/i);
  if (igMatch?.[1]) {
    const candidate = igMatch[1].toLowerCase();
    if (!["p", "reel", "reels", "stories", "explore", "accounts"].includes(candidate)) {
      instagramHandle = `@${candidate}`;
    }
  }

  let facebookUrl = "";
  const fbMatch = html.match(/https?:\/\/(?:www\.)?facebook\.com\/([a-zA-Z0-9._-]{2,60})/i);
  if (fbMatch?.[1]) {
    const candidate = fbMatch[1].toLowerCase();
    if (!["tr", "sharer", "share", "plugins", "dialog"].includes(candidate)) {
      facebookUrl = `https://facebook.com/${fbMatch[1]}`;
    }
  }

  let whatsappDigits = "";
  const waMatch =
    html.match(/https?:\/\/(?:wa\.me|api\.whatsapp\.com\/send\?phone=)\/?(\d{10,15})/i) ??
    html.match(/whatsapp\.com\/send\?[^"']*phone=(\d{10,15})/i);
  if (waMatch?.[1]) {
    whatsappDigits = waMatch[1];
  }

  return { instagramHandle, facebookUrl, whatsappDigits };
}

export function detectPlatform(html: string): string {
  const lower = html.toLowerCase();
  if (lower.includes("wixstatic.com") || lower.includes("wix.com")) return "Wix";
  if (lower.includes("elementor")) return "WordPress / Elementor";
  if (lower.includes("wp-content") || lower.includes("wordpress")) return "WordPress";
  if (lower.includes("rdstation") || lower.includes("d335luupugsy2")) return "RD Station";
  if (lower.includes("canva.site") || lower.includes("canva-cdn")) return "Canva Site";
  if (lower.includes("webflow")) return "Webflow";
  if (lower.includes("squarespace")) return "Squarespace";
  if (lower.includes("site.com.br") || lower.includes("webnode")) return "Construtor Mensal";
  if (lower.includes("shopify")) return "Shopify";
  if (lower.includes("_next/static")) return "Next.js";
  return "Custom";
}

export function extractCopyrightYear(html: string): number | null {
  const footerMatch = html.match(/<footer[\s\S]*?<\/footer>/i);
  const scope = footerMatch ? footerMatch[0] : html.slice(-6000);
  const matches = [...scope.matchAll(/(?:©|&copy;|copyright)[^0-9]{0,20}(20[1-2]\d)/gi)];
  const years = matches
    .map((match) => Number(match[1]))
    .filter((year) => year >= 2010 && year <= 2030);
  if (years.length === 0) return null;
  return Math.max(...years);
}

export function extractDeveloperCredit(
  html: string,
  siteHostname: string,
): { agencyName: string; agencyUrl: string } {
  const normalizedSelf = siteHostname.toLowerCase().replace(/^www\./, "");
  const footerMatch = html.match(/<footer[\s\S]*?<\/footer>/i);
  const scope = footerMatch ? footerMatch[0] : html.slice(-8000);

  const creditAnchorRegex =
    /(?:desenvolvido\s+por|feito\s+por|criado\s+por|produzido\s+por|desenvolvimento\s*:?|site\s+por|powered\s+by|developed\s+by|ag[eê]ncia)\s*[:\-–—]?\s*(?:<[^>]+>\s*)*<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i;
  const anchorMatch = scope.match(creditAnchorRegex);
  if (anchorMatch?.[1]) {
    const href = anchorMatch[1].trim();
    const rawText = (anchorMatch[2] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    try {
      const host = new URL(href).hostname.toLowerCase().replace(/^www\./, "");
      if (host !== normalizedSelf && !IGNORED_AGENCY_HOSTS.has(host)) {
        return {
          agencyName: rawText.slice(0, 80) || host,
          agencyUrl: href,
        };
      }
    } catch {
      return { agencyName: "", agencyUrl: "" };
    }
  }

  const creditTextRegex =
    /(?:desenvolvido\s+por|feito\s+por|criado\s+por|produzido\s+por|developed\s+by)\s*[:\-–—]?\s*([A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9 .&_-]{1,50})/i;
  const plainScope = scope.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const textMatch = plainScope.match(creditTextRegex);
  if (textMatch?.[1]) {
    const name = textMatch[1].trim().replace(/[|•·,.;]+$/, "");
    if (name.length >= 2) {
      return { agencyName: name, agencyUrl: "" };
    }
  }

  const authorMeta = html.match(/<meta[^>]+name=["']author["'][^>]+content=["']([^"']{2,60})["']/i);
  if (authorMeta?.[1]) {
    const author = authorMeta[1].trim();
    if (/ag[eê]ncia|studio|digital|web|dev|tech|solu[cç]/i.test(author)) {
      return { agencyName: author, agencyUrl: "" };
    }
  }

  return { agencyName: "", agencyUrl: "" };
}

export function detectMonthlyFeeInAgencyHtml(html: string): {
  status: AgencyMonthlyStatus;
  evidence: string;
} {
  const plain = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

  for (const pattern of NO_MONTHLY_PATTERNS) {
    const match = plain.match(pattern);
    if (match && typeof match.index === "number") {
      const snippet = plain.slice(Math.max(0, match.index - 40), match.index + 80).trim();
      return { status: "no", evidence: snippet };
    }
  }

  for (const pattern of MONTHLY_FEE_PATTERNS) {
    const match = plain.match(pattern);
    if (match && typeof match.index === "number") {
      const snippet = plain.slice(Math.max(0, match.index - 40), match.index + 80).trim();
      return { status: "yes", evidence: snippet };
    }
  }

  return { status: "unknown", evidence: "" };
}

async function safeFetchHtml(url: string, timeoutMs: number): Promise<{ html: string; ms: number; finalUrl: string } | null> {
  if (!isSafePublicUrl(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ProspectorSiteAudit/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    const finalUrl = response.url || url;
    if (!isSafePublicUrl(finalUrl)) return null;
    const text = await response.text();
    return {
      html: text.slice(0, 250_000),
      ms: Date.now() - started,
      finalUrl,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function auditBusinessWebsite(rawWebsiteUrl: string): Promise<SiteAuditResult> {
  const normalized = normalizeUrl(rawWebsiteUrl);
  if (!normalized) {
    return {
      siteStatus: "no_site",
      sitePlatform: "",
      siteHasHttps: null,
      siteHasViewport: null,
      siteCopyrightYear: null,
      siteResponseMs: null,
      instagramHandle: "",
      facebookUrl: "",
      whatsappDigits: "",
      agencyName: "",
      agencyUrl: "",
      agencyChargesMonthly: "unknown",
      agencyFeeEvidence: "",
      suggestedTagNames: ["sem-site"],
    };
  }

  if (isSocialOnlyUrl(normalized)) {
    const social = extractSocialSignals(normalized);
    return {
      siteStatus: "social_only",
      sitePlatform: "Social / Linktree",
      siteHasHttps: normalized.startsWith("https://"),
      siteHasViewport: true,
      siteCopyrightYear: null,
      siteResponseMs: null,
      instagramHandle: social.instagramHandle,
      facebookUrl: social.facebookUrl,
      whatsappDigits: social.whatsappDigits,
      agencyName: "",
      agencyUrl: "",
      agencyChargesMonthly: "unknown",
      agencyFeeEvidence: "",
      suggestedTagNames: ["so-redes"],
    };
  }

  const fetched = await safeFetchHtml(normalized, 6500);
  if (!fetched) {
    return {
      siteStatus: "site_outdated",
      sitePlatform: "Unreachable",
      siteHasHttps: normalized.startsWith("https://"),
      siteHasViewport: null,
      siteCopyrightYear: null,
      siteResponseMs: null,
      instagramHandle: "",
      facebookUrl: "",
      whatsappDigits: "",
      agencyName: "",
      agencyUrl: "",
      agencyChargesMonthly: "unknown",
      agencyFeeEvidence: "",
      suggestedTagNames: ["site-antigo"],
    };
  }

  const finalParsed = new URL(fetched.finalUrl);
  const siteHasHttps = finalParsed.protocol === "https:";
  const siteHasViewport = /<meta[^>]+name=["']viewport["']/i.test(fetched.html);
  const sitePlatform = detectPlatform(fetched.html);
  const siteCopyrightYear = extractCopyrightYear(fetched.html);
  const socials = extractSocialSignals(fetched.html);
  const credit = extractDeveloperCredit(fetched.html, finalParsed.hostname);

  let agencyChargesMonthly: AgencyMonthlyStatus = "unknown";
  let agencyFeeEvidence = "";

  if (sitePlatform === "Wix" || sitePlatform === "Squarespace" || sitePlatform === "Construtor Mensal") {
    agencyChargesMonthly = "yes";
    agencyFeeEvidence = `Plataforma recorrente detectada: ${sitePlatform}`;
  }

  if (credit.agencyUrl && isSafePublicUrl(credit.agencyUrl)) {
    const agencyPage = await safeFetchHtml(credit.agencyUrl, 5000);
    if (agencyPage) {
      const feeCheck = detectMonthlyFeeInAgencyHtml(agencyPage.html);
      if (feeCheck.status !== "unknown") {
        agencyChargesMonthly = feeCheck.status;
        agencyFeeEvidence = feeCheck.evidence;
      }
    }
  }

  const currentYear = new Date().getFullYear();
  const isOutdated =
    !siteHasHttps ||
    !siteHasViewport ||
    (siteCopyrightYear !== null && siteCopyrightYear <= currentYear - 2) ||
    fetched.ms > 3500;

  let siteStatus: SiteStatus = "has_site";
  if (agencyChargesMonthly === "yes") {
    siteStatus = "agency_monthly";
  } else if (isOutdated) {
    siteStatus = "site_outdated";
  }

  const suggestedTagNames: string[] = [];
  if (siteStatus === "agency_monthly") suggestedTagNames.push("paga-mensalidade");
  if (isOutdated) suggestedTagNames.push("site-antigo");
  if (!siteHasHttps) suggestedTagNames.push("sem-https");
  if (!siteHasViewport) suggestedTagNames.push("nao-mobile");
  if (sitePlatform === "Wix") suggestedTagNames.push("usa-wix");

  return {
    siteStatus,
    sitePlatform,
    siteHasHttps,
    siteHasViewport,
    siteCopyrightYear,
    siteResponseMs: fetched.ms,
    instagramHandle: socials.instagramHandle,
    facebookUrl: socials.facebookUrl,
    whatsappDigits: socials.whatsappDigits,
    agencyName: credit.agencyName,
    agencyUrl: credit.agencyUrl,
    agencyChargesMonthly,
    agencyFeeEvidence,
    suggestedTagNames,
  };
}
