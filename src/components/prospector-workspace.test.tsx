import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it } from "vitest";
import { PreferencesProvider } from "@/components/preferences";
import { ProspectorWorkspace } from "@/components/prospector-workspace";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { createDemoWorkspaceData } from "@/lib/demo-data";
import type { WorkspacePayload } from "@/lib/types";

afterEach(() => {
  cleanup();
});

function buildDemoPayload(): WorkspacePayload {
  const demo = createDemoWorkspaceData();
  return {
    mode: "visitor",
    userEmail: null,
    hasGooglePlacesKey: false,
    leads: demo.leads,
    tags: demo.tags,
  };
}

describe("ProspectorWorkspace UI and WCAG 2.2 AA accessibility", () => {
  it("should filter leads by site status, switch to list view, and open manual WhatsApp modal", async () => {
    render(
      <PreferencesProvider initialLanguage="en" initialTheme="light">
        <SiteHeader user={null} authHubUrl="http://localhost:3100" />
        <main id="main-content">
          <ProspectorWorkspace initialData={buildDemoPayload()} />
        </main>
        <SiteFooter />
      </PreferencesProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Filters/i }));
    const siteSelect = screen.getByLabelText("Site: All");
    fireEvent.change(siteSelect, { target: { value: "agency_monthly" } });
    expect(screen.getByText(/Mendes & Rocha Odontologia/i)).toBeInTheDocument();
    expect(screen.queryByText(/Dr\. Rafael Lima Advocacia/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "List" }));
    expect(screen.getByRole("table")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Mendes & Rocha Odontologia/i }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open in WhatsApp/i })).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/5583900001002"),
    );

    fireEvent.click(screen.getByRole("tab", { name: "3-day follow-up" }));
    const textarea = screen.getByLabelText(/Message ready to review/i) as HTMLTextAreaElement;
    expect(textarea.value).toContain("confirmar se conseguiram ver");
  });

  it("should pass axe-core WCAG 2.2 AA checks with zero violations", async () => {
    const { container } = render(
      <PreferencesProvider initialLanguage="en" initialTheme="light">
        <SiteHeader user={null} authHubUrl="http://localhost:3100" />
        <main id="main-content">
          <ProspectorWorkspace initialData={buildDemoPayload()} />
        </main>
        <SiteFooter />
      </PreferencesProvider>,
    );

    const results = await axe.run(container, {
      rules: {
        "color-contrast": { enabled: false },
      },
    });
    expect(results.violations).toEqual([]);
  });
});
