import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink, Loading, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { AREA_LABELS, describeVariant, parseStockArea, stockAreaSlug } from "@/lib/constants";
import { listPendingDonations } from "@/lib/data/stock";

export const metadata: Metadata = { title: "Doações sem destinatário" };

export default function PendingPage(props: PageProps<"/estoque/[area]/doados">) {
  return (
    <Suspense fallback={<Loading />}>
      <Pending {...props} />
    </Suspense>
  );
}

async function Pending({ params, searchParams }: PageProps<"/estoque/[area]/doados">) {
  const [{ area: slug }, query] = await Promise.all([params, searchParams]);
  const area = parseStockArea(slug);
  if (!area) notFound();
  await requireArea(area);
  const list = await listPendingDonations(area);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Doações sem destinatário"
        description={`${AREA_LABELS[area]}: saídas avulsas lançadas como "Doado" sem dizer para quem.`}
        actions={
          <ButtonLink href={`/estoque/${stockAreaSlug(area)}`} variant="secondary">
            Voltar ao estoque
          </ButtonLink>
        }
      />
      {query.ok && (
        <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-emerald-900">
          Destinatário registrado.
        </p>
      )}
      <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
        {list.length === 0 && <li className="px-4 py-3 text-stone-600">Nenhuma pendente.</li>}
        {list.map((d) => (
          <li key={d.id}>
            <Link
              href={`/estoque/${slug}/doados/${d.id}`}
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-stone-50"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {d.categoryName} — {describeVariant(d)}
                </p>
                <p className="text-sm text-stone-600">
                  {d.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {d.userName}
                  {d.notes && ` · ${d.notes}`}
                </p>
              </div>
              <span className="whitespace-nowrap text-sm font-medium">{d.quantity} un.</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
