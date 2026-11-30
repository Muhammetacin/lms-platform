import type { Metadata } from "next";
import FirstLoginForm from "./first-login-form";

export const metadata: Metadata = {
  title: "Eerste keer aanmelden | LMS Platform",
  robots: { index: false, follow: false },
};

export default function FirstLoginPage() {
  return <FirstLoginForm />;
}
