"use client";

import { useId, useState, type FormEvent } from "react";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { useInterfaceLanguage } from "@/components/interface-language";
import { assignableEmployeeRole } from "@/lib/employee-role-policy";
import { interfaceText, organizationRoleLabel } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";
import type { EmployeeProfile } from "@/lib/employee-profile-core";

export function EmployeeRoleControl({ employee, canAssignAdmin, platformAdmin = false, onSave }: {
  employee: EmployeeProfile;
  canAssignAdmin: boolean;
  platformAdmin?: boolean;
  onSave(role: EmployeeProfile["role"]): void;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const id = useId();
  const [role, setRole] = useState(employee.role);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);
  const roles = platformAdmin ? ["MEMBER", "COACH", "ADMIN", "OWNER"] as const
    : canAssignAdmin ? ["MEMBER", "COACH", "ADMIN"] as const : ["MEMBER", "COACH"] as const;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !assignableEmployeeRole(role, platformAdmin)) return;
    setPending(true);
    setFeedback(null);
    const generic = t("De rol kon niet worden opgeslagen.", "Rol kaydedilemedi.");
    try {
      const response = await tenantFetch(`/api/organizations/employees/${encodeURIComponent(employee.id)}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (response.ok) {
        onSave(role);
        setFeedback({ message: t("Rol opgeslagen.", "Rol kaydedildi."), error: false });
      } else {
        const body = await response.json().catch(() => null);
        const message = body?.error === "employee_role_account_inactive"
          ? t("Laat de leerling eerst het account activeren.", "Önce öğrencinin hesabını etkinleştirmesini sağlayın.")
          : body?.error === "last_owner_required"
            ? t("Een school heeft minstens één actieve directeur nodig.", "Bir okulun en az bir etkin müdürü olmalıdır.")
            : generic;
        setFeedback({ message, error: true });
      }
    } catch {
      setFeedback({ message: generic, error: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="employee-form" onSubmit={save}>
      <div className="form-field">
        <label id={`${id}-label`} htmlFor={id}>{t("Schoolrol", "Okul rolü")}</label>
        <CourseBuilderSelect<EmployeeProfile["role"]> id={id} labelId={`${id}-label`} name="role" value={role}
          options={roles.map((value) => ({ value, label: organizationRoleLabel(value, language) }))}
          onValueChange={setRole} disabled={pending} />
      </div>
      <button className="primary-action employee-role-save" type="submit" disabled={pending || role === employee.role}>{t("Rol opslaan", "Rolü kaydet")}</button>
      {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.message}</p>}
    </form>
  );
}
