import { describe, expect, it } from "vitest";
import { appBaseUrlForHost, sanitizeRelativeNextPath } from "@/lib/auth-public";
import { parseCsvLeads } from "@/lib/csv-import";
import { createDemoWorkspaceData } from "@/lib/demo-data";
import {
  buildLookupUrls,
  buildWhatsAppUrl,
  generateLeadMessage,
  normalizeBrazilianPhone,
} from "@/lib/message-templates";
import { isExcludedBusiness } from "@/lib/niches";
import { computeLeadScore, extractNeighborhoodFromAddress } from "@/lib/places-scanner";
import {
  detectMonthlyFeeInAgencyHtml,
  detectPlatform,
  extractCopyrightYear,
  extractDeveloperCredit,
  extractSocialSignals,
  isSafePublicUrl,
  isSocialOnlyUrl,
} from "@/lib/site-auditor";

describe("Prospector domain and security logic", () => {
  it("should reject e-commerce, restaurants, and retail while accepting service businesses", () => {
    expect(isExcludedBusiness("Hamburgueria do Zé")).toBe(true);
    expect(isExcludedBusiness("Supermercado Central", ["supermarket"])).toBe(true);
    expect(isExcludedBusiness("Pizzaria Bella", ["pizza_restaurant"])).toBe(true);
    expect(isExcludedBusiness("Clínica Bella Derme", ["beauty_salon"])).toBe(false);
    expect(isExcludedBusiness("Dr. Rafael Lima Advocacia", ["lawyer"])).toBe(false);
    expect(isExcludedBusiness("Flat JPA Beach Haus", ["lodging"])).toBe(false);
  });

  it("should block private SSRF URLs and detect social-only links", () => {
    expect(isSafePublicUrl("http://localhost:3000")).toBe(false);
    expect(isSafePublicUrl("http://127.0.0.1/admin")).toBe(false);
    expect(isSafePublicUrl("http://192.168.1.10")).toBe(false);
    expect(isSafePublicUrl("http://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isSafePublicUrl("https://flatjpa.com.br")).toBe(true);

    expect(isSocialOnlyUrl("https://linktr.ee/clinica")).toBe(true);
    expect(isSocialOnlyUrl("https://www.instagram.com/flat.jpa/")).toBe(true);
    expect(isSocialOnlyUrl("https://flatjpa.com.br")).toBe(false);
  });

  it("should extract footer developer credits, platform, year, socials, and agency monthly fees", () => {
    const html = `
      <html>
        <body>
          <a href="https://instagram.com/clinicabessa">IG</a>
          <a href="https://wa.me/5583999017517">WA</a>
          <script src="https://static.wixstatic.com/app.js"></script>
          <footer>
            <p>© 2020 Clínica Bessa · Desenvolvido por <a href="https://agenciapb.com.br">Agência PB Digital</a></p>
          </footer>
        </body>
      </html>
    `;

    expect(detectPlatform(html)).toBe("Wix");
    expect(extractCopyrightYear(html)).toBe(2020);
    expect(extractSocialSignals(html)).toEqual({
      instagramHandle: "@clinicabessa",
      facebookUrl: "",
      whatsappDigits: "5583999017517",
    });
    expect(extractDeveloperCredit(html, "clinicabessa.com.br")).toEqual({
      agencyName: "Agência PB Digital",
      agencyUrl: "https://agenciapb.com.br",
    });

    const monthly = detectMonthlyFeeInAgencyHtml(
      "<main><h2>Planos mensais</h2><p>Hospedagem e manutenção por R$ 199/mês com mensalidade fixa.</p></main>",
    );
    expect(monthly.status).toBe("yes");
    expect(monthly.evidence.toLowerCase()).toContain("mensa");

    const oneTime = detectMonthlyFeeInAgencyHtml(
      "<main><p>Site profissional com pagamento único e sem mensalidade.</p></main>",
    );
    expect(oneTime.status).toBe("no");
  });

  it("should generate tailored manual WhatsApp messages for no-site vs outdated/monthly-fee leads", () => {
    const { leads } = createDemoWorkspaceData();
    const noSiteLead = leads.find((l) => l.siteStatus === "no_site")!;
    const monthlyLead = leads.find((l) => l.siteStatus === "agency_monthly")!;

    const msgNoSite = generateLeadMessage(noSiteLead, "initial");
    expect(msgNoSite).toContain("não tem um site próprio");
    expect(msgNoSite).toContain("48h");

    const msgMonthly = generateLeadMessage(monthlyLead, "initial");
    expect(msgMonthly).toContain("última atualização");
    expect(msgMonthly).toContain("mensalidade");
    expect(msgMonthly).toContain(monthlyLead.agencyName);

    const waUrl = buildWhatsAppUrl("(83) 99901-7517", "Olá!");
    expect(waUrl).toBe("https://wa.me/5583999017517?text=Ol%C3%A1!");
    expect(normalizeBrazilianPhone("83993165070")).toBe("5583993165070");

    const lookups = buildLookupUrls(monthlyLead);
    expect(lookups.instagram).toContain("site%3Ainstagram.com");
    expect(lookups.agency).toContain("mensalidade");
  });

  it("should parse CSV leads while filtering excluded business types and computing scores", () => {
    const csv = [
      "nome;telefone;site;nicho;bairro;cidade;instagram",
      "Clínica Vida;(83) 99999-1111;;dentistas;Manaíra;João Pessoa;clinicavida",
      "Hamburgueria Express;(83) 99999-2222;;beleza_auto;Bessa;João Pessoa;",
    ].join("\n");

    const parsed = parseCsvLeads(csv, { niche: "estetica", city: "João Pessoa" });
    expect(parsed.skippedExcluded).toBe(1);
    expect(parsed.leads).toHaveLength(1);
    expect(parsed.leads[0]?.whatsappDigits).toBe("5583999991111");
    expect(parsed.leads[0]?.instagramHandle).toBe("@clinicavida");
    expect(
      computeLeadScore({
        siteStatus: "no_site",
        googleRating: 4.9,
        googleReviewCount: 60,
        whatsappDigits: "5583999991111",
      }),
    ).toBe(100);
  });

  it("should extract Brazilian neighborhoods from Google Maps formatted addresses", () => {
    expect(
      extractNeighborhoodFromAddress(
        "Av. Edson Ramalho, 100 - Manaíra, João Pessoa - PB, 58038-100, Brasil",
        "João Pessoa",
      ),
    ).toBe("Manaíra");
    expect(
      extractNeighborhoodFromAddress(
        "Av. Gov. Argemiro de Figueiredo, 200 - Jardim Oceania, João Pessoa - PB",
        "João Pessoa",
      ),
    ).toBe("Jardim Oceania");
    expect(extractNeighborhoodFromAddress("João Pessoa - PB, Brasil", "João Pessoa")).toBe("");
  });

  it("should sanitize relative redirect paths and resolve local vs production hosts", () => {
    expect(sanitizeRelativeNextPath("/leads?tab=1")).toBe("/leads?tab=1");
    expect(sanitizeRelativeNextPath("//evil.com")).toBe("/");
    expect(appBaseUrlForHost("localhost:3900")).toBe("http://localhost:3900");
    expect(appBaseUrlForHost("prospector.daviandrade.dev")).toBe(
      "https://prospector.daviandrade.dev",
    );
  });
});
