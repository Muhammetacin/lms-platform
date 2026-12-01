"use client";

import { useId, useState } from "react";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { useInterfaceLanguage } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";
import { progressLabels } from "@/lib/learning-progress";
import type { ReportFilters } from "@/lib/reporting-core";

export function ReportStatusSelect({ initialStatus }: { initialStatus: ReportFilters["status"] }) {
  const id = useId();
  const t = interfaceText(useInterfaceLanguage());
  const [status, setStatus] = useState(initialStatus);
  return (
    <div className="form-field report-status-filter">
      <label id={`${id}-label`} htmlFor={id}>{t("Voortgangsstatus", "İlerleme durumu")}</label>
      <CourseBuilderSelect<ReportFilters["status"]> id={id} labelId={`${id}-label`} name="status" value={status}
        options={[
          { value: "", label: t("Alle statussen", "Tüm durumlar") },
          { value: "notStarted", label: t(progressLabels.notStarted, "Başlanmadı") },
          { value: "inProgress", label: t(progressLabels.inProgress, "Devam ediyor") },
          { value: "completed", label: t(progressLabels.completed, "Tamamlandı") },
        ]}
        onValueChange={setStatus} />
    </div>
  );
}
