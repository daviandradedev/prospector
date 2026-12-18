import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/jetbrains-mono";
import { Toaster } from "sonner";
import { PreferencesProvider } from "@/components/preferences";
import { SessionKeepAlive } from "@/components/session-keep-alive";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getServerSessionUser } from "@/lib/api/auth";
import { authHubUrlForHost } from "@/lib/auth-public";
import type { Language, Theme } from "@/lib/i18n";
import { translate } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "Prospector · Crie Seu Site Agora",
  description:
    "Painel CRM estilo GitLab com scanner Google Places, auditor de sites/agências e gerador manual de abordagens no WhatsApp.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
};

function detectLanguage(cookieLang: string | undefined, acceptLanguage: string | null): Language {
  if (cookieLang === "en" || cookieLang === "pt") return cookieLang;
  if (acceptLanguage && acceptLanguage.toLowerCase().startsWith("en")) return "en";
  return "pt";
}

function detectTheme(cookieTheme: string | undefined): Theme {
  return cookieTheme === "dark" ? "dark" : "light";
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [cookieStore, requestHeaders, user] = await Promise.all([
    cookies(),
    headers(),
    getServerSessionUser(),
  ]);

  const initialLanguage = detectLanguage(
    cookieStore.get("language")?.value,
    requestHeaders.get("accept-language"),
  );
  const initialTheme = detectTheme(cookieStore.get("theme")?.value);
  const authHubUrl = authHubUrlForHost(requestHeaders.get("host"));

  return (
    <html
      lang={initialLanguage === "pt" ? "pt-BR" : "en"}
      className={initialTheme === "dark" ? "dark" : undefined}
      suppressHydrationWarning
    >
      <body>
        <PreferencesProvider initialLanguage={initialLanguage} initialTheme={initialTheme}>
          <a href="#main-content" className="skip-link">
            {translate(initialLanguage, "skipToContent")}
          </a>
          <SessionKeepAlive signedIn={Boolean(user)} />
          <SiteHeader user={user} authHubUrl={authHubUrl} />
          <main id="main-content" tabIndex={-1} className="flex min-h-0 flex-1 flex-col lg:overflow-hidden">
            {children}
          </main>
          <SiteFooter />
          <Toaster richColors position="bottom-right" />
        </PreferencesProvider>
      </body>
    </html>
  );
}
