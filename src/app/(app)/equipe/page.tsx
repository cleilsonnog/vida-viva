import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Badge, ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { canManageMember, coordinatedAreas, requireUser } from "@/lib/auth";
import { AREA_LABELS, areaSlug, parseArea } from "@/lib/constants";
import { listTeam } from "@/lib/data/team";
import { formatPhone } from "@/lib/text";
import { addTeamMember, removeTeamMember, resetTeamPassword } from "./actions";
import { AddMemberForm } from "./add-member-form";
import { MemberActions } from "./member-actions";

export const metadata: Metadata = { title: "Minha equipe" };

export default function TeamPage(props: PageProps<"/equipe">) {
  return (
    <Suspense fallback={<Loading />}>
      <Team {...props} />
    </Suspense>
  );
}

async function Team({ searchParams }: PageProps<"/equipe">) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  const areas = coordinatedAreas(user);
  if (areas.length === 0) redirect("/sem-acesso");
  const asked = typeof query.area === "string" ? parseArea(query.area) : null;
  const area = asked && areas.includes(asked) ? asked : areas[0];
  const team = await listTeam(area);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Minha equipe"
        description="Inclua os voluntários da sua área. Cada um recebe uma senha temporária e cria a própria no primeiro acesso."
        actions={
          <ButtonLink href="/imprimir/voluntarios" variant="secondary">
            Imprimir folha de cadastro
          </ButtonLink>
        }
      />

      {areas.length > 1 && (
        <nav aria-label="Áreas" className="flex flex-wrap gap-2">
          {areas.map((a) => (
            <Link
              key={a}
              href={`/equipe?area=${areaSlug(a)}`}
              aria-current={a === area ? "page" : undefined}
              className={`min-h-11 rounded-full px-4 py-2 text-sm ring-1 ${
                a === area ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-stone-800 ring-stone-300 hover:bg-stone-50"
              }`}
            >
              {AREA_LABELS[a]}
            </Link>
          ))}
        </nav>
      )}

      <Card className="space-y-3">
        <h2 className="text-lg font-medium">Adicionar voluntário — {AREA_LABELS[area]}</h2>
        {/* key: trocar de área remonta o formulário limpo. */}
        <AddMemberForm key={area} action={addTeamMember.bind(null, area)} areaLabel={AREA_LABELS[area]} />
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">
          Equipe de {AREA_LABELS[area]} ({team.length})
        </h2>
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {team.length === 0 && <li className="px-4 py-3 text-stone-600">Ninguém nesta área ainda.</li>}
          {team.map((m) => {
            const canRemove = m.role === "VOLUNTARIO" && m.id !== user.id;
            const canReset = m.active && canManageMember(user, m);
            return (
              <li key={m.id} className="space-y-2 px-4 py-3">
                <div>
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {m.name}
                    {m.role === "COORDENADOR" && <Badge tone="emerald">Coordenador</Badge>}
                    {m.isAdmin && <Badge>Admin</Badge>}
                    {!m.active && <Badge tone="red">Bloqueado</Badge>}
                    {m.id === user.id && <Badge>Você</Badge>}
                  </p>
                  <p className="text-sm break-all text-stone-600">{m.email}</p>
                  {m.phone ? (
                    <p className="text-sm">
                      <a href={`tel:${m.phone}`} className="text-brand-800 underline underline-offset-2">
                        {formatPhone(m.phone)}
                      </a>
                      {" · "}
                      <a href={`https://wa.me/55${m.phone}`} target="_blank" rel="noopener noreferrer" className="text-brand-800 underline underline-offset-2">
                        WhatsApp
                      </a>
                    </p>
                  ) : (
                    <p className="text-sm text-stone-500">Sem telefone</p>
                  )}
                  {m.areas.length > 1 && (
                    <p className="text-sm text-stone-500">
                      Também em:{" "}
                      {m.areas
                        .filter((a) => a.area !== area)
                        .map((a) => AREA_LABELS[a.area])
                        .join(", ")}
                    </p>
                  )}
                </div>
                {(canRemove || canReset) && (
                  <MemberActions
                    name={m.name}
                    resetAction={canReset ? resetTeamPassword.bind(null, area, m.id) : undefined}
                    removeAction={canRemove ? removeTeamMember.bind(null, area, m.id) : undefined}
                  />
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-stone-500">
          Para tornar alguém coordenador, bloquear uma conta ou trocar a senha de quem também atua em outra área, fale com o
          administrador.
        </p>
      </section>
    </div>
  );
}
