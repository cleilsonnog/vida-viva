import Link from "next/link";
import { Suspense } from "react";
import { Badge, ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { getActiveEvent } from "@/lib/data/events";
import { hasArea, isCoordinator, requireUser } from "@/lib/auth";
import { AREA_LABELS, AREAS, type Area } from "@/lib/constants";
import { formatDate } from "@/lib/text";

const AREA_LINKS: Partial<Record<Area, string>> = {
  CADASTRO: "/familias",
  ROUPAS: "/estoque/roupas",
  KIDS: "/estoque/kids",
  CESTAS: "/estoque/cestas",
};

export default function HomePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  // Ler a sessão antes do banco: deixa a página dinâmica (por requisição).
  const user = await requireUser();
  const event = await getActiveEvent();
  const myAreas = AREAS.filter((a) => hasArea(user, a));

  return (
    <>
      <PageHeader
        title={`Olá, ${user.name.split(" ")[0]}`}
        description={
          event ? `Evento ativo: ${event.name} — ${formatDate(event.date)}` : "Nenhum evento ativo."
        }
        actions={<ButtonLink href="/familias/nova">Cadastro rápido</ButtonLink>}
      />

      <h2 className="mb-3 text-lg font-medium">Minhas áreas</h2>
      {myAreas.length === 0 && (
        <p className="text-stone-600">
          Você ainda não foi colocado em nenhuma área. Fale com a coordenação.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {myAreas.map((area) => {
          const href = AREA_LINKS[area];
          const content = (
            <Card className={href ? "h-full hover:border-emerald-600" : "h-full opacity-70"}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-medium">{AREA_LABELS[area]}</h3>
                <Badge tone={isCoordinator(user, area) ? "emerald" : "stone"}>
                  {isCoordinator(user, area) ? "Coordenador" : "Voluntário"}
                </Badge>
              </div>
              <p className="mt-2 text-sm text-stone-600">
                {href ? "Abrir" : "Em construção — próxima etapa"}
              </p>
            </Card>
          );
          return href ? (
            <Link key={area} href={href}>
              {content}
            </Link>
          ) : (
            <div key={area}>{content}</div>
          );
        })}
      </div>
    </>
  );
}
