import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/db";
import { users } from "@/db/schema";
import { Badge, ButtonLink, Loading, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { AREA_LABELS } from "@/lib/constants";
import { formatPhone } from "@/lib/text";

export const metadata: Metadata = { title: "Voluntários" };

export default function UsersPage() {
  return (
    <>
      <PageHeader
        title="Voluntários"
        description="Quem acessa a plataforma e em quais áreas."
        actions={
          <>
            <ButtonLink href="/imprimir/voluntarios" variant="secondary">
              Imprimir folha de cadastro
            </ButtonLink>
            <ButtonLink href="/voluntarios/novo">Novo voluntário</ButtonLink>
          </>
        }
      />
      <Suspense fallback={<Loading />}>
        <UserList />
      </Suspense>
    </>
  );
}

async function UserList() {
  await requireAdmin();
  const list = await db.query.users.findMany({
    columns: { id: true, name: true, email: true, phone: true, isAdmin: true, active: true },
    with: { areas: true },
    orderBy: asc(users.name),
  });

  return (
    <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
      {list.map((u) => (
        <li key={u.id}>
          <Link href={`/voluntarios/${u.id}`} className="block px-4 py-3 hover:bg-stone-50">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{u.name}</span>
              {u.isAdmin && <Badge tone="emerald">Admin</Badge>}
              {!u.active && <Badge tone="red">Bloqueado</Badge>}
            </div>
            <p className="text-sm text-stone-600">
              {u.email}
              {u.phone && ` · ${formatPhone(u.phone)}`}
              {u.areas.length > 0 &&
                ` · ${u.areas
                  .map((a) => `${AREA_LABELS[a.area]}${a.role === "COORDENADOR" ? " (coord.)" : ""}`)
                  .join(", ")}`}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
