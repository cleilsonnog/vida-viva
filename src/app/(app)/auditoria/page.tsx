import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button, ButtonLink, Card, Field, Input, Loading, PageHeader, Select } from "@/components/ui";
import { describeAudit, AUDIT_ACTIONS, AUDIT_ENTITIES } from "@/lib/audit-labels";
import { requireAdmin } from "@/lib/auth";
import { AUDIT_PAGE_SIZE, listAuditLogs, listAuditUsers, type AuditFilters } from "@/lib/data/audit";
import { isUuid } from "@/lib/text";

export const metadata: Metadata = { title: "Auditoria" };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export default function AuditPage(props: PageProps<"/auditoria">) {
  return (
    <>
      <PageHeader
        title="Auditoria"
        description="Quem fez o quê e quando. Os registros não podem ser alterados nem apagados por aqui."
      />
      <Suspense fallback={<Loading />}>
        <Audit {...props} />
      </Suspense>
    </>
  );
}

async function Audit({ searchParams }: PageProps<"/auditoria">) {
  await requireAdmin();
  const q = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const filters: AuditFilters = {
    userId: isUuid(str(q.quem)) ? str(q.quem) : undefined,
    entity: str(q.oque) in AUDIT_ENTITIES ? str(q.oque) : undefined,
    action: str(q.acao) in AUDIT_ACTIONS ? str(q.acao) : undefined,
    from: ISO.test(str(q.de)) ? str(q.de) : undefined,
    to: ISO.test(str(q.ate)) ? str(q.ate) : undefined,
    page: Math.max(1, Number.parseInt(str(q.pagina), 10) || 1),
  };
  const [{ rows, total }, people] = await Promise.all([listAuditLogs(filters), listAuditUsers()]);
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));

  const pageHref = (page: number) => {
    const params = new URLSearchParams(
      Object.entries({ quem: filters.userId, oque: filters.entity, acao: filters.action, de: filters.from, ate: filters.to })
        .filter(([, v]) => v)
        .map(([k, v]) => [k, String(v)]),
    );
    params.set("pagina", String(page));
    return `/auditoria?${params}`;
  };

  return (
    <div className="space-y-4">
      <Card>
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          <Field label="Quem" htmlFor="quem">
            <Select
              id="quem"
              name="quem"
              defaultValue={filters.userId ?? ""}
              placeholder="Todos"
              options={Object.fromEntries(people.map((p) => [p.id, p.name]))}
            />
          </Field>
          <Field label="O quê" htmlFor="oque">
            <Select id="oque" name="oque" defaultValue={filters.entity ?? ""} placeholder="Tudo" options={AUDIT_ENTITIES} />
          </Field>
          <Field label="Ação" htmlFor="acao">
            <Select id="acao" name="acao" defaultValue={filters.action ?? ""} placeholder="Todas" options={AUDIT_ACTIONS} />
          </Field>
          <Field label="De" htmlFor="de">
            <Input id="de" name="de" type="date" defaultValue={filters.from} />
          </Field>
          <Field label="Até" htmlFor="ate">
            <Input id="ate" name="ate" type="date" defaultValue={filters.to} />
          </Field>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-5">
            <Button type="submit">Filtrar</Button>
            <ButtonLink href="/auditoria" variant="secondary">
              Limpar
            </ButtonLink>
          </div>
        </form>
      </Card>

      <p className="text-sm text-stone-600">
        {total.toLocaleString("pt-BR")} {total === 1 ? "registro" : "registros"}
        {pages > 1 && ` · página ${filters.page} de ${pages}`}
      </p>

      <ol className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
        {rows.length === 0 && <li className="px-4 py-3 text-stone-600">Nenhum registro com esses filtros.</li>}
        {rows.map((r) => {
          const failed = r.action === "LOGIN_FAILED";
          return (
            <li key={r.id} className={`space-y-1 px-4 py-3 ${failed ? "bg-red-50/60" : ""}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p>
                  <span className="font-medium">{r.userName ?? (failed ? "Desconhecido" : "Sistema")}</span>{" "}
                  <span className="text-stone-700">{describeAudit(r)}</span>
                  {r.familyId && (
                    <>
                      {" · "}
                      <Link href={`/familias/${r.familyId}`} className="text-brand-800 underline">
                        {r.familyCode ? `ficha nº ${r.familyCode}` : "ver família"}
                      </Link>
                    </>
                  )}
                  {r.entity === "user" && r.entityId && r.targetUserName && r.action !== "LOGIN" && r.action !== "LOGOUT" && (
                    <>
                      {" · "}
                      <Link href={`/voluntarios/${r.entityId}`} className="text-brand-800 underline">
                        ver voluntário
                      </Link>
                    </>
                  )}
                </p>
                <time className="text-sm tabular-nums text-stone-500" dateTime={r.createdAt.toISOString()}>
                  {r.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                </time>
              </div>
              {r.details != null && (
                <details className="text-xs text-stone-500">
                  <summary className="cursor-pointer hover:text-stone-800">Detalhes técnicos</summary>
                  <pre className="mt-1 overflow-x-auto rounded bg-stone-50 p-2">
                    {JSON.stringify({ registro: r.entity, id: r.entityId, ...(r.details as object) }, null, 2)}
                  </pre>
                </details>
              )}
            </li>
          );
        })}
      </ol>

      {pages > 1 && (
        <nav className="flex items-center justify-between gap-2">
          {filters.page > 1 ? (
            <ButtonLink href={pageHref(filters.page - 1)} variant="secondary">
              ← Mais recentes
            </ButtonLink>
          ) : (
            <span />
          )}
          {filters.page < pages && (
            <ButtonLink href={pageHref(filters.page + 1)} variant="secondary">
              Mais antigos →
            </ButtonLink>
          )}
        </nav>
      )}
    </div>
  );
}
