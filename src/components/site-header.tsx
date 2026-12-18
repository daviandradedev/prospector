"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { LogIn, LogOut, Mail, Menu, UserRound, X } from "lucide-react";
import { BrandWordmark, LanguageToggle, ProjectBrand, ThemeToggle } from "@daviandrade/ui";
import { authClient } from "@/lib/auth-client";
import type { SessionUser } from "@/lib/api/auth";
import { CONTACT_URL, PORTFOLIO_URL } from "@/lib/site-links";
import { usePreferences } from "@/components/preferences";

function subscribeNoop() {
  return () => {};
}

export function SiteHeader({
  user,
  authHubUrl,
}: {
  user: SessionUser | null;
  authHubUrl: string;
}) {
  const { language, theme, setLanguage, setTheme, t } = usePreferences();
  const [menuOpen, setMenuOpen] = useState(false);
  const signInHref = useSyncExternalStore(
    subscribeNoop,
    () => `${authHubUrl}/?callbackURL=${encodeURIComponent(window.location.href)}`,
    () => authHubUrl,
  );

  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  async function handleSignOut() {
    await authClient.signOut();
    window.location.reload();
  }

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <div className="site-header-left">
          <a
            href={PORTFOLIO_URL}
            className="header-wordmark"
            title="daviandrade.dev"
            aria-label={`daviandrade.dev. ${t("opensInNewTab")}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <BrandWordmark variant="dandrade" title="daviandrade.dev" />
          </a>
        </div>

        <div className="site-header-center">
          <Link href="/" className="inline-flex items-center no-underline">
            <ProjectBrand name={t("appName")} />
          </Link>
        </div>

        <div className="site-header-tools">
          <div className="site-header-desktop-controls">
            <a
              href={`${CONTACT_URL}?lang=${language}`}
              className="header-pill-link"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("contact")}
              <span className="sr-only">. {t("opensInNewTab")}</span>
            </a>
            <LanguageToggle language={language} onLanguageChange={setLanguage} />
            <ThemeToggle theme={theme} language={language} onThemeChange={setTheme} />
            {user ? (
              <div className="header-account-menu">
                <Link href="/api/auth/handoff" prefetch={false} className="header-pill-link header-account-chip">
                  <UserRound size={15} aria-hidden="true" />
                  <span>{user.name.split(" ")[0]}</span>
                </Link>
                <div className="header-account-dropdown">
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="header-dropdown-action"
                  >
                    <LogOut size={14} aria-hidden="true" />
                    <span>{t("signOut")}</span>
                  </button>
                </div>
              </div>
            ) : (
              <a href={signInHref} className="header-pill-primary">
                <LogIn size={14} aria-hidden="true" />
                <span>{t("signIn")}</span>
              </a>
            )}
          </div>

          <button
            type="button"
            className={`mobile-menu-trigger ${menuOpen ? "invisible pointer-events-none" : ""}`}
            aria-label={menuOpen ? t("closeMenu") : t("openMenu")}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Menu size={19} aria-hidden="true" />
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div
          className="da-glass-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={t("openMenu")}
        >
          <button
            type="button"
            className="da-glass-backdrop"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setMenuOpen(false)}
          />
          <button
            type="button"
            className="da-glass-close"
            aria-label={t("closeMenu")}
            onClick={() => setMenuOpen(false)}
          >
            <X size={19} aria-hidden="true" />
          </button>
          <div className="da-glass-stack">
            <div className="da-glass-toggles-row" style={{ ["--lg-i" as string]: 0 }}>
              <LanguageToggle language={language} onLanguageChange={setLanguage} />
              <ThemeToggle theme={theme} language={language} onThemeChange={setTheme} />
            </div>
            <div className="da-glass-nav">
              <a
                href={`${CONTACT_URL}?lang=${language}`}
                className="da-glass-pill"
                style={{ ["--lg-i" as string]: 1 }}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMenuOpen(false)}
              >
                <span className="da-glass-icon" aria-hidden="true">
                  <Mail size={15} />
                </span>
                <span className="da-glass-label">{t("contact")}</span>
              </a>
              {user ? (
                <>
                  <Link
                    href="/api/auth/handoff"
                    prefetch={false}
                    className="da-glass-pill"
                    style={{ ["--lg-i" as string]: 2 }}
                    onClick={() => setMenuOpen(false)}
                  >
                    <span className="da-glass-icon" aria-hidden="true">
                      <UserRound size={15} />
                    </span>
                    <span className="da-glass-label">{user.name}</span>
                  </Link>
                  <button
                    type="button"
                    className="da-glass-pill"
                    style={{ ["--lg-i" as string]: 3 }}
                    onClick={() => void handleSignOut()}
                  >
                    <span className="da-glass-icon" aria-hidden="true">
                      <LogOut size={15} />
                    </span>
                    <span className="da-glass-label">{t("signOut")}</span>
                  </button>
                </>
              ) : (
                <a
                  href={signInHref}
                  className="da-glass-pill"
                  style={{ ["--lg-i" as string]: 2 }}
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="da-glass-icon" aria-hidden="true">
                    <LogIn size={15} />
                  </span>
                  <span className="da-glass-label">{t("signIn")}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
