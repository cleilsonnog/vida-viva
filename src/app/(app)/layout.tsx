import Link from "next/link";
import { Suspense } from "react";
import { logout } from "@/app/login/actions";
import { hasArea, requireUser } from "@/lib/auth";
import { STOCK_AREAS, stockAreaSlug } from "@/lib/constants";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/" className="text-lg font-semibold text-emerald-800">
            Vida Viva
          </Link>
          <Suspense fallback={<div className="h-6 flex-1" />}>
            <UserNav />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}

async function UserNav() {
  const user = await requireUser();
  const stockArea = STOCK_AREAS.find((a) => hasArea(user, a));
  const links = [
    { href: "/familias", label: "Famílias" },
    ...(stockArea ? [{ href: `/estoque/${stockAreaSlug(stockArea)}`, label: "Estoque" }] : []),
    ...(user.isAdmin
      ? [
          { href: "/voluntarios", label: "Voluntários" },
          { href: "/eventos", label: "Eventos" },
        ]
      : []),
  ];

  return (
    <>
      <nav className="flex flex-1 flex-wrap gap-4 text-stone-700">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="py-1 hover:text-emerald-800">
            {l.label}
          </Link>
        ))}
      </nav>
      <form action={logout} className="flex items-center gap-3 text-sm text-stone-600">
        <span>{user.name}</span>
        <button type="submit" className="underline hover:text-stone-900">
          Sair
        </button>
      </form>
    </>
  );
}
