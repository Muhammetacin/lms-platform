"use client";

import { useState } from "react";
import { FilterPicker } from "@/components/filter-picker";
import { useInterfaceLanguage } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";
import { progressLabels } from "@/lib/learning-progress";
import type { ReportStatus } from "@/lib/reporting-core";

export function ReportStatusSelect({ initialStatuses }: { initialStatuses: ReportStatus[] }) {
  const t = interfaceText(useInterfaceLanguage());
  const [statuses, setStatuses] = useState(initialStatuses);
  return (
    <>
      <input type="hidden" name="status" value={statuses.join(",")} />
      <FilterPicker label={t("Voortgangsstatus", "İlerleme durumu")} allLabel={t("Alle statussen", "Tüm durumlar")}
        selected={statuses} onChange={setStatuses} options={[
          { value: "notStarted", label: t(progressLabels.notStarted, "Başlanmadı") },
          { value: "inProgress", label: t(progressLabels.inProgress, "Devam ediyor") },
          { value: "completed", label: t(progressLabels.completed, "Tamamlandı") },
        ]} />
    </>
  );
}
