"use client";

import { useEffect, useRef, useState } from "react";
import { KChip, KMedal, type MedalGrade } from "@/components/kademe-ui";
import { trophyIcons } from "@/components/trophy-icons";
import { UiIcon } from "@/components/ui-icon";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { platinumTrophy, trophyCatalog, trophyGradeLabel, trophyXp, yearPresentTrophy, type TrophyGrade } from "@/lib/learner-trophy-core";

const grades: TrophyGrade[] = ["BRONZE", "SILVER", "GOLD", "PLATINUM"];
/** De lijst komt uit de app: een nieuwe trofee staat vanzelf ook op de website. */
const trophies = [...trophyCatalog, platinumTrophy, yearPresentTrophy];
const earnedIds = new Set(["eerste-stap", "quizstarter", "aan-de-slag", "eerste-badge", "op-dreef", "present", "foutloos", "gediplomeerd", "doorzetter", "trouwe-leerling"]);

const medal = (grade: TrophyGrade) => grade.toLowerCase() as MedalGrade;

export function TrophyScreen({ language }: { language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const index = language === "tr" ? 1 : 0;
  const [openId, setOpenId] = useState<string | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const opened = trophies.find((trophy) => trophy.id === openId);
  const total = trophies.length;
  const earnedTotal = trophies.filter((trophy) => earnedIds.has(trophy.id)).length;
  const share = Math.floor((earnedTotal / total) * 100);

  useEffect(() => {
    if (!openId) return;
    closeButton.current?.focus({ preventScroll: true });
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenId(null);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.getElementById(`trophy-${openId}`)?.focus({ preventScroll: true });
    };
  }, [openId]);

  const stateLine = (earned: boolean) => <><UiIcon name={earned ? "check" : "lock"} /><span>{earned ? t("Behaald", "Kazanıldı") : t("Niet behaald", "Kazanılmadı")}</span></>;
  return <>
    <div className="learner-main" inert={Boolean(opened)}>
      <div className="learner-profile">
        <section className="profile-section profile-trophies">
          <div className="profile-section-head">
            <div><h3 className="as-h2">{t("Trofeeën", "Kupalar")}</h3><p>{t(`${earnedTotal} van ${total} behaald (${share}%)`, `${total} kupadan ${earnedTotal} kazanıldı (%${share})`)}</p></div>
            <p className="profile-section-hint"><UiIcon name="info" />{t("Tik op een trofee voor uitleg", "Açıklama için bir kupaya dokun")}</p>
          </div>
          <div className="profile-trophy-groups">
            {grades.map((grade) => {
              const group = trophies.filter((trophy) => trophy.grade === grade);
              const earned = group.filter((trophy) => earnedIds.has(trophy.id)).length;
              return (
                <section className="profile-trophy-group" key={grade}>
                  <h4 className="as-h3">
                    <span className="profile-grade-dot" data-grade={medal(grade)} aria-hidden="true" />{trophyGradeLabel(grade, language)}
                    <span className="profile-trophy-group-count">{" · "}{t(`${earned} van ${group.length}`, `${group.length} kupadan ${earned}`)}</span>
                  </h4>
                  <ul className="profile-trophy-grid">
                    {group.map((trophy) => {
                      const isEarned = earnedIds.has(trophy.id);
                      return (
                        <li key={trophy.id}>
                          <article className="profile-trophy" data-grade={medal(grade)} data-earned={isEarned || undefined}>
                            <button type="button" className="profile-trophy-button" aria-haspopup="dialog" id={`trophy-${trophy.id}`} onClick={() => setOpenId(trophy.id)}>
                              <KMedal shape="hex" grade={medal(grade)} icon={trophyIcons[trophy.id] ?? "trophy"} earned={isEarned} />
                              <span className="profile-trophy-name">{trophy.title[index]}</span>
                              <span className="profile-trophy-state">{stateLine(isEarned)}</span>
                            </button>
                          </article>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </section>
      </div>
    </div>
    {opened ? (
      <div className="l-over" onClick={(event) => { if (event.target === event.currentTarget) setOpenId(null); }}>
        <div className="course-builder-dialog course-builder-dialog--confirmation" role="dialog" aria-labelledby="trophy-title">
          <div className="course-builder-dialog__header">
            <div><h4 className="as-h2" id="trophy-title">{opened.title[index]}</h4></div>
            <button className="course-builder-dialog__close" type="button" ref={closeButton} aria-label={t("Sluiten", "Kapat")} onClick={() => setOpenId(null)}>×</button>
          </div>
          <div className="course-builder-dialog__body">
            <div className="profile-trophy-detail" data-earned={earnedIds.has(opened.id) || undefined}>
              <KMedal shape="hex" grade={medal(opened.grade)} icon={trophyIcons[opened.id] ?? "trophy"} earned={earnedIds.has(opened.id)} size={96} />
              <p className="profile-trophy-detail-grade"><KChip icon="trophy" tone="accent">{trophyGradeLabel(opened.grade, language)}</KChip></p>
              <p>{opened.description[index]}</p>
              <p className="profile-trophy-detail-state">{stateLine(earnedIds.has(opened.id))}</p>
              <p className="profile-trophy-detail-xp">{t("Beloning", "Ödül")}: +{trophyXp[opened.grade]} XP</p>
            </div>
          </div>
        </div>
      </div>
    ) : null}
  </>;
}
