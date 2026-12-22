"use client";

import { useEffect } from "react";

const CHECK_KEY = "kademe-session-checked";
const CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;

function recentlyChecked() {
  try {
    return Date.now() - Number(sessionStorage.getItem(CHECK_KEY) ?? 0) < CHECK_INTERVAL_MS;
  } catch {
    return false;
  }
}

/** LMS-188 (#267): asks the server at most twice a day to keep an active user signed in. Failing is silent: the session simply ends. */
export function SessionKeeper() {
  useEffect(() => {
    function check() {
      if (document.visibilityState !== "visible" || recentlyChecked()) return;
      try {
        sessionStorage.setItem(CHECK_KEY, String(Date.now()));
      } catch { /* Without storage every page load checks. */ }
      // Read the answer to the end: an unread response keeps the request open in the browser.
      void fetch("/api/auth/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
        .then((response) => response.text()).catch(() => {});
    }
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, []);
  return null;
}
