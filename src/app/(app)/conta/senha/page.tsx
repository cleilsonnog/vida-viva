import type { Metadata } from "next";
import { Suspense } from "react";
import { PasswordForm } from "@/components/password-form";
import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Alterar minha senha" };

export default function ChangePasswordPage() {
  return (
    <div className="max-w-md">
      <PageHeader title="Alterar minha senha" description="Use uma senha que só você saiba." />
      <Card>
        <Suspense>
          <Guarded />
        </Suspense>
      </Card>
    </div>
  );
}

async function Guarded() {
  const user = await requireUser();
  return <PasswordForm askCurrent personal={[user.name]} />;
}
