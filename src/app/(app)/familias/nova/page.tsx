import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { QuickRegistrationForm } from "./quick-registration-form";

export const metadata: Metadata = { title: "Cadastro rápido" };

export default function QuickRegistrationPage() {
  return (
    <>
      <PageHeader
        title="Cadastro rápido"
        description="O essencial para atender hoje. A assistência social completa a ficha depois."
      />
      <QuickRegistrationForm />
    </>
  );
}
