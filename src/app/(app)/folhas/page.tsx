import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, Loading, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { AREA_LABELS, SERVICE_AREAS, STOCK_AREAS, areaSlug, stockAreaSlug } from "@/lib/constants";

export const metadata: Metadata = { title: "Folhas de papel" };

// Plano C do dia de ação: se o sistema ou a internet cair, cada posto anota no papel e alguém digita
// depois. As folhas têm os campos das telas, na mesma ordem. Qualquer voluntário pode imprimir.
export default function SheetsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Sheets />
    </Suspense>
  );
}

async function Sheets() {
  await requireUser();
  const groups: { title: string; description: string; links: { label: string; href: string }[] }[] = [
    {
      title: "Recepção e cadastro",
      description: "A ficha de cadastro é uma família por folha; a de presença tem 25 linhas.",
      links: [
        { label: "Ficha de cadastro", href: "/imprimir/folhas/cadastro" },
        { label: "Presença", href: "/imprimir/folhas/presenca" },
      ],
    },
    {
      title: "Entregas",
      description: "Uma linha por entrega, com as categorias da área no topo.",
      links: STOCK_AREAS.map((a) => ({ label: AREA_LABELS[a], href: `/imprimir/folhas/entregas?area=${stockAreaSlug(a)}` })),
    },
    {
      title: "Doações recebidas",
      description: "Um lote (doador) por folha.",
      links: STOCK_AREAS.map((a) => ({ label: AREA_LABELS[a], href: `/imprimir/folhas/doacoes?area=${stockAreaSlug(a)}` })),
    },
    {
      title: "Atendimentos",
      description: "Uma linha por pessoa atendida, com os tipos de serviço numerados.",
      links: SERVICE_AREAS.map((a) => ({ label: AREA_LABELS[a], href: `/imprimir/folhas/atendimentos?area=${areaSlug(a)}` })),
    },
    {
      title: "Outras",
      description: "Já existiam nas próprias telas.",
      links: [{ label: "Pesquisa de satisfação", href: "/imprimir/pesquisa" }],
    },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title="Folhas de papel"
        description="Para o caso de o sistema ou a internet cair no dia: cada posto anota no papel e alguém digita depois. Imprima antes do dia e deixe algumas em cada posto."
      />

      {groups.map((g) => (
        <Card key={g.title} className="space-y-3">
          <div>
            <h2 className="text-lg font-medium">{g.title}</h2>
            <p className="text-sm text-stone-600">{g.description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {g.links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 font-medium text-stone-800 hover:bg-stone-50"
              >
                {l.label}
              </Link>
            ))}
          </div>
        </Card>
      ))}

      <Card className="space-y-2 text-sm text-stone-700">
        <h2 className="text-lg font-medium text-stone-900">Depois: como digitar</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Digite <strong>com o evento do dia ainda ativo</strong>: presença, entregas e atendimentos contam para o evento
            ativo.
          </li>
          <li>Comece pelos cadastros: a família nova só ganha o nº da ficha ao ser digitada. Anote o nº na folha.</li>
          <li>Sem o nº da ficha, procure pelo nome ou pelo telefone anotados.</li>
          <li>
            Nascimento: se na folha estiver só a idade (ex.: &quot;8 anos&quot;), use &quot;Só a idade&quot;; se estiver
            &quot;NS&quot; ou em branco porque não sabiam, use &quot;Não sabe&quot;.
          </li>
          <li>Entrega que passar do limite (ou cesta sem inscrição ativa): o coordenador libera ao digitar, com o motivo.</li>
          <li>
            Marque a coluna ✓ de cada linha digitada e entregue as folhas à coordenação: elas têm dados pessoais (guardar em
            local fechado ou destruir).
          </li>
        </ol>
      </Card>
    </div>
  );
}
