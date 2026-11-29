"use client";

import { useState } from "react";

export function LearnerAwardSharing({ awardId, initiallyShared }: { awardId: string; initiallyShared: boolean }) {
  const [shared, setShared] = useState(initiallyShared);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function changeVisibility() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/learn/profile/awards/${awardId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sharedWithColleagues: !shared }),
      });
      if (!response.ok) {
        setError("Zichtbaarheid kon niet worden aangepast.");
        return;
      }
      setShared(!shared);
    } catch {
      setError("De server is niet bereikbaar. Probeer opnieuw.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <p role="status">{shared ? "Zichtbaar voor collega’s" : "Privé"}</p>
      <button className="secondary-action" type="button" onClick={changeVisibility} disabled={pending}>
        {shared ? "Delen uitschakelen" : "Delen met collega’s"}
      </button>
      {error ? <p className="error-message" role="alert">{error}</p> : null}
    </>
  );
}
