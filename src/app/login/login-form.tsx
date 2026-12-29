"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LanguagePicker, useInterfaceLanguage } from "@/components/interface-language";
import { LoginFormView } from "@/components/login-form-view";
import { createLoginRequest, loginErrorMessage } from "@/lib/login-form-core";

export function LoginForm({ destination }: { destination: string }) {
  const language = useInterfaceLanguage();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [errorCode, setErrorCode] = useState<unknown>(undefined);
  // LMS-189 (#268): na het juiste wachtwoord vraagt de server soms een code; tot dan alleen in het geheugen.
  const [waiting, setWaiting] = useState<{ email: string; password: string } | null>(null);
  const [passwordVisible, setPasswordVisible] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const values = new FormData(event.currentTarget);
    const email = waiting?.email ?? values.get("email");
    const password = waiting?.password ?? values.get("password");
    const code = values.get("code");
    if (typeof email !== "string" || typeof password !== "string") {
      setErrorCode("invalid_request");
      return;
    }

    setPending(true);
    setErrorCode(undefined);
    try {
      const response = await fetch("/api/auth/login", createLoginRequest(email, password, typeof code === "string" ? code : undefined, values.get("rememberDevice") !== null));
      if (!response.ok) {
        let errorCode: unknown = null;
        try {
          const body: unknown = await response.json();
          if (typeof body === "object" && body !== null && "error" in body) {
            errorCode = body.error;
          }
        } catch {
          // The response body is untrusted; the same generic error is shown.
        }
        if (errorCode === "two_factor_required") {
          setWaiting({ email, password });
          return;
        }
        if (errorCode === "invalid_credentials") setWaiting(null);
        setErrorCode(errorCode ?? "unknown");
        return;
      }

      router.replace(destination);
      router.refresh();
    } catch {
      setErrorCode("unknown");
    } finally {
      setPending(false);
    }
  }

  return <LoginFormView pending={pending} language={language} languageControl={<LanguagePicker />} errorMessage={errorCode === undefined ? null : loginErrorMessage(errorCode, language)} onSubmit={handleSubmit}
    codeStep={waiting !== null} onBack={() => { setWaiting(null); setErrorCode(undefined); }}
    passwordVisible={passwordVisible} onTogglePassword={() => setPasswordVisible((visible) => !visible)} />;
}
