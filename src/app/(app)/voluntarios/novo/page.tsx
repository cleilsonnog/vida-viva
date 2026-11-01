import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createUser } from "../actions";
import { UserForm } from "../user-form";

export const metadata: Metadata = { title: "Novo voluntário" };

export default function NewUserPage() {
  return (
    <>
      <PageHeader title="Novo voluntário" />
      <Suspense>
        <Guarded />
      </Suspense>
    </>
  );
}

async function Guarded() {
  await requireAdmin();
  return <UserForm action={createUser} />;
}
