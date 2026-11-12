import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { db } from "@/db";
import { users } from "@/db/schema";
import { Loading, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { resetPassword, updateUser } from "../actions";
import { ResetPassword } from "../reset-password";
import { UserForm } from "../user-form";
import { isUuid } from "@/lib/text";

export const metadata: Metadata = { title: "Editar voluntário" };

export default function EditUserPage({ params }: PageProps<"/voluntarios/[id]">) {
  return (
    <>
      <PageHeader title="Editar voluntário" />
      <Suspense fallback={<Loading />}>
        <EditUser params={params} />
      </Suspense>
    </>
  );
}

async function EditUser({ params }: { params: PageProps<"/voluntarios/[id]">["params"] }) {
  const [{ id }] = await Promise.all([params, requireAdmin()]);
  if (!isUuid(id)) notFound();
  const user = await db.query.users.findFirst({
    where: eq(users.id, id),
    columns: { id: true, name: true, email: true, phone: true, isAdmin: true, active: true },
    with: { areas: { columns: { area: true, role: true } } },
  });
  if (!user) notFound();
  return (
    <div className="space-y-4">
      <UserForm action={updateUser.bind(null, user.id)} user={user} />
      <ResetPassword action={resetPassword.bind(null, user.id)} />
    </div>
  );
}
