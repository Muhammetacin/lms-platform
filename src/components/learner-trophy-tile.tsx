"use client";

import { useState } from "react";
import { CourseBuilderDialog } from "@/components/course-builder-dialog";
import { useInterfaceLanguage } from "@/components/interface-language";
import { KChip, KMedal, type MedalGrade } from "@/components/kademe-ui";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { interfaceText } from "@/lib/interface-language";

export type TrophyTileProps = {
  id: string;
  title: string;
  description: string;
  grade: MedalGrade;
  gradeLabel: string;
  icon: UiIconName;
  earned: boolean;
  /** "Behaald op 8 november 2026", "Behaald" of "Nog niet behaald". */
  stateText: string;
  xp: string;
};

/**
 * v1.4.15 (#212): één trofee in de trofeeënkast. De tegel toont zeshoek, naam en "Behaald" of "Niet behaald";
 * een tik opent de uitleg (graad, wat je ervoor doet, wanneer behaald, beloning) in een dialoog.
 */
export function LearnerTrophyTile({ id, title, description, grade, gradeLabel, icon, earned, stateText, xp }: TrophyTileProps) {
  const t = interfaceText(useInterfaceLanguage());
  const [open, setOpen] = useState(false);
  return (
    <article className="profile-trophy" data-grade={grade} data-earned={earned || undefined} aria-labelledby={`trophy-${id}`}>
      <button type="button" className="profile-trophy-button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <KMedal shape="hex" grade={grade} icon={icon} earned={earned} size={56} />
        <span className="profile-trophy-name" id={`trophy-${id}`}>{title}</span>
        <span className="profile-trophy-state">
          <UiIcon name={earned ? "check" : "lock"} />
          {earned ? t("Behaald", "Kazanıldı") : t("Niet behaald", "Kazanılmadı")}
        </span>
      </button>
      <CourseBuilderDialog open={open} title={title} size="confirmation" onClose={() => setOpen(false)}>
        <div className="profile-trophy-detail" data-earned={earned || undefined}>
          <KMedal shape="hex" grade={grade} icon={icon} earned={earned} size={96} />
          <p className="profile-trophy-detail-grade"><KChip icon="trophy" tone="accent">{gradeLabel}</KChip></p>
          <p>{description}</p>
          <p className="profile-trophy-detail-state">
            <UiIcon name={earned ? "check" : "lock"} />{stateText}
          </p>
          <p className="profile-trophy-detail-xp">{t("Beloning", "Ödül")}: +{xp} XP</p>
        </div>
      </CourseBuilderDialog>
    </article>
  );
}
