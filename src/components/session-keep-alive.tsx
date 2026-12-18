"use client";

import { useEffect } from "react";
import { authClient } from "@/lib/auth-client";

const LAST_REFRESH_KEY = "prospector_session_refreshed_at";
const ONE_DAY_MS = 86_400_000;

export function SessionKeepAlive({ signedIn }: { signedIn: boolean }) {
  useEffect(() => {
    if (!signedIn) return;
    try {
      const last = Number(window.localStorage.getItem(LAST_REFRESH_KEY) || "0");
      if (Date.now() - last < ONE_DAY_MS) return;
      void authClient.getSession().then(() => {
        window.localStorage.setItem(LAST_REFRESH_KEY, String(Date.now()));
      });
    } catch {
      return;
    }
  }, [signedIn]);

  return null;
}
