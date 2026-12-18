import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LOCAL_APP_URL,
  LOCAL_AUTH_HUB_URL,
  PROD_APP_URL,
  PROD_AUTH_HUB_URL,
  appBaseUrlForHost,
  authHubUrlForHost,
  isLocalHost,
  sanitizeRelativeNextPath,
} from "@/lib/auth-public";

describe("auth-public URL resolution", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("detects localhost and 127.0.0.1 hosts", () => {
    expect(isLocalHost("localhost:3900")).toBe(true);
    expect(isLocalHost("127.0.0.1:3900")).toBe(true);
    expect(isLocalHost("prospector.daviandrade.dev")).toBe(false);
    expect(isLocalHost(null)).toBe(false);
  });

  it("resolves app and hub URLs from host headers without leaking localhost in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3900");
    vi.stubEnv("NEXT_PUBLIC_AUTH_URL", "http://localhost:3100");

    expect(appBaseUrlForHost("prospector.daviandrade.dev")).toBe(PROD_APP_URL);
    expect(appBaseUrlForHost(null)).toBe(PROD_APP_URL);
    expect(authHubUrlForHost("prospector.daviandrade.dev")).toBe(PROD_AUTH_HUB_URL);
    expect(appBaseUrlForHost("localhost:3900")).toBe(LOCAL_APP_URL);
    expect(authHubUrlForHost("localhost:3900")).toBe(LOCAL_AUTH_HUB_URL);
  });

  it("sanitizes relative redirect paths and rejects external URLs", () => {
    expect(sanitizeRelativeNextPath("/?stage=ready")).toBe("/?stage=ready");
    expect(sanitizeRelativeNextPath("https://evil.example/steal")).toBe("/");
    expect(sanitizeRelativeNextPath("//evil.example")).toBe("/");
    expect(sanitizeRelativeNextPath("/\\evil.example")).toBe("/");
    expect(sanitizeRelativeNextPath("")).toBe("/");
  });
});
