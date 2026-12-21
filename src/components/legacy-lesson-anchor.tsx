"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** v1.4.11: oude links naar /learn/courses/[id]#lesson-[les] gaan naar het nieuwe lesscherm. */
export function LegacyLessonAnchor({ lessons }: { lessons: ReadonlyArray<readonly [string, string]> }) {
  const router = useRouter();
  useEffect(() => {
    const match = /^#lesson-([0-9a-f-]{36})$/i.exec(window.location.hash);
    if (!match) return;
    const target = lessons.find(([id]) => id === match[1]);
    if (target) router.replace(target[1]);
  }, [lessons, router]);
  return null;
}
