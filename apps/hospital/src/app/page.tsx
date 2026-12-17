"use client";
import { ActionLink } from "@ocaise/ui";
import { useAuthLanguage } from "@ocaise/apps-shared/auth-localization";
import { StaffHeader, words } from "./workspace";

export default function HospitalHomePage() {
  const { language, t } = useAuthLanguage();
  const say = words(language);
  return (
    <div className="oc hospital">
      <StaffHeader />
      <main className="entry stack">
        <h1>
          {say("Hospital workspace", "अस्पताल कार्यक्षेत्र", "रुग्णालय कार्यक्षेत्र")}
        </h1>
        <p>
          {say(
            "Sign in with your staff account and authenticator to open your assigned workspace.",
            "अपने कार्यक्षेत्र के लिए कर्मचारी खाते और प्रमाणक से साइन इन करें।",
            "तुमचे कार्यक्षेत्र उघडण्यासाठी कर्मचारी खाते आणि प्रमाणक वापरून साइन इन करा.",
          )}
        </p>
        <ActionLink href="/login">{t("Sign in")}</ActionLink>
      </main>
    </div>
  );
}
