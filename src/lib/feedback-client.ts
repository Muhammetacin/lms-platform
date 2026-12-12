import { RELEASE_VERSION } from "./release-version.ts";
import { FEEDBACK_LIMITS, feedbackAttachmentTypes, type FeedbackContext } from "./feedback-core.ts";

/** LMS-145: what the browser fills in automatically for a report. Only the path of the page, never the query. */
export function collectFeedbackContext(language: string): FeedbackContext & { courseId: string | null } {
  const path = window.location.pathname;
  const course = /\/courses\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i.exec(path);
  const root = document.documentElement;
  const theme = root.dataset.theme && root.dataset.themeMode ? `${root.dataset.theme}-${root.dataset.themeMode}` : null;
  return {
    pagePath: path,
    userAgent: navigator.userAgent.slice(0, FEEDBACK_LIMITS.userAgentMax),
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    appVersion: RELEASE_VERSION,
    language,
    theme,
    courseId: course?.[1] ?? null,
  };
}

export type ScreenshotCheck = { ok: true } | { ok: false; reason: "type" | "size" | "count" };

/** Same limits as the server, so the user hears it before uploading. */
export function checkScreenshot(file: { type: string; size: number }, alreadySelected: number): ScreenshotCheck {
  if (alreadySelected >= FEEDBACK_LIMITS.attachmentsPerTicket) return { ok: false, reason: "count" };
  if (!(feedbackAttachmentTypes as readonly string[]).includes(file.type)) return { ok: false, reason: "type" };
  if (file.size === 0 || file.size > FEEDBACK_LIMITS.attachmentMaxBytes) return { ok: false, reason: "size" };
  return { ok: true };
}

/** A pasted image has no useful name: give it one with the time. */
export function pastedScreenshotName(type: string, now = new Date()) {
  const extension = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  const stamp = now.toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
  return `screenshot-${stamp}.${extension}`;
}
