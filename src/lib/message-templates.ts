import { AGENCY_SITE_URL } from "@/lib/site-links";
import type { Lead } from "@/lib/types";

export type MessageVariant = "initial" | "followup_3d" | "followup_7d";

export function normalizeBrazilianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  if (digits.length >= 12 && digits.length <= 15) {
    return digits;
  }
  return "";
}

export function buildWhatsAppUrl(phoneOrDigits: string, message: string): string {
  const digits = normalizeBrazilianPhone(phoneOrDigits);
  if (!digits) return "";
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildLookupUrls(lead: Pick<Lead, "name" | "city" | "neighborhood" | "agencyName" | "googleMapsUrl">) {
  const location = [lead.neighborhood, lead.city].filter(Boolean).join(" ");
  const query = `${lead.name} ${location}`.trim();
  return {
    google: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
    instagram: `https://www.google.com/search?q=${encodeURIComponent(`site:instagram.com "${lead.name}" ${lead.city}`)}`,
    facebook: `https://www.google.com/search?q=${encodeURIComponent(`site:facebook.com "${lead.name}" ${lead.city}`)}`,
    maps:
      lead.googleMapsUrl ||
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
    agency: lead.agencyName
      ? `https://www.google.com/search?q=${encodeURIComponent(`"${lead.agencyName}" mensalidade site`)}`
      : "",
  };
}

export function generateLeadMessage(lead: Lead, variant: MessageVariant = "initial"): string {
  const greetingName = lead.name.trim();
  const hello = greetingName ? `Olá, ${greetingName}!` : "Olá!";
  const locationNote = lead.neighborhood
    ? `aqui em ${lead.neighborhood} (${lead.city})`
    : `aqui em ${lead.city}`;
  const ratingCompliment =
    lead.googleRating !== null && lead.googleRating >= 4.4
      ? " Vi suas avaliações excelentes no Google, parabéns pelo trabalho!"
      : "";
  const intro = `${hello} Tudo bem? Me chamo Davi, sou desenvolvedor de sites aqui em João Pessoa e criei o Crie Seu Site Agora, um estúdio que faz sites profissionais para pequenos negócios.${ratingCompliment}`;

  if (variant === "followup_3d") {
    return [
      `${greetingName ? `Oi, ${greetingName}!` : "Oi!"} Tudo bem?`,
      "",
      "Passando só para confirmar se você conseguiu ver minha mensagem anterior sobre montar uma prévia navegável do seu site, sem compromisso.",
      "",
      `Se quiser ver exemplos reais antes, deixei aqui: ${AGENCY_SITE_URL}. Qualquer dúvida estou por aqui!`,
    ].join("\n");
  }

  if (variant === "followup_7d") {
    return [
      hello,
      "",
      "Só dando um último alô para não incomodar: caso decida criar ou repaginar seu site nos próximos meses (preço único, sem mensalidade e domínio .com.br incluso), pode contar comigo.",
      "",
      `Fica salvo meu contato e o site com modelos: ${AGENCY_SITE_URL}. Sucesso aí!`,
    ].join("\n");
  }

  if (lead.siteStatus === "no_site" || lead.siteStatus === "social_only") {
    const channelHint =
      lead.siteStatus === "social_only"
        ? "reparei que no Google você usa apenas link de rede social/Linktree e ainda não tem um site próprio no ar"
        : "reparei que você ainda não tem um site próprio aparecendo no Google";

    return [
      intro,
      "",
      `Pesquisei o seu perfil ${locationNote} e ${channelHint}. Hoje muita gente pesquisa no Google antes de entrar em contato, e um site rápido, bonito no celular e com botão direto pro WhatsApp passa bem mais confiança na hora de fechar.`,
      "",
      "Funciona assim:",
      "• Monto uma prévia real e navegável do site em até 48h, sem compromisso",
      "• Você só paga (no Pix) se aprovar",
      "• Valor único a partir de R$ 590, sem mensalidade",
      "• Domínio .com.br incluso no 1º ano (depois, renovação de só R$ 40/ano)",
      "",
      `Exemplos reais para testar: ${AGENCY_SITE_URL}`,
      "",
      "Qualquer dúvida, fico à disposição. Se preferir, podemos marcar uma conversa rápida por vídeo ou presencial.",
      "",
      "Posso montar uma prévia para você avaliar?",
    ].join("\n");
  }

  const auditHints: string[] = [];
  if (lead.siteCopyrightYear && lead.siteCopyrightYear <= new Date().getFullYear() - 2) {
    auditHints.push(`vi que o rodapé está em ${lead.siteCopyrightYear}`);
  }
  if (lead.siteHasHttps === false) {
    auditHints.push("vi que ele ainda está sem cadeado HTTPS");
  }
  if (lead.siteHasViewport === false) {
    auditHints.push("notei que no celular ele fica difícil de ler");
  }
  if (lead.agencyChargesMonthly === "yes" && lead.agencyName) {
    auditHints.push(`notei que foi feito com ${lead.agencyName}`);
  } else if (lead.sitePlatform === "Wix") {
    auditHints.push("vi que hoje está rodando no Wix");
  }

  const auditSentence =
    auditHints.length > 0 ? ` (${auditHints.join(" e ")})` : "";

  return [
    intro,
    "",
    `Estava olhando o seu site (${lead.websiteUrl})${auditSentence} e queria tirar duas dúvidas rápidas: quando foi a última atualização dele e você costuma pagar alguma mensalidade/manutenção hoje?`,
    "",
    "Faço repaginada completa para deixar o site bem mais rápido no celular, com visual moderno e focado em levar o cliente direto pro WhatsApp — com valor único bem acessível (a partir de R$ 590), zero mensalidade e prévia pronta em até 48h para aprovar antes de pagar.",
    "",
    `Se quiser ver exemplos reais do meu trabalho: ${AGENCY_SITE_URL}`,
    "",
    "Faz sentido eu mostrar como ficaria uma versão atualizada para você?",
  ].join("\n");
}
