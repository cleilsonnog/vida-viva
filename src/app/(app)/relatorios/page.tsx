import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, Loading, PageHeader } from "@/components/ui";
import { requireReports } from "@/lib/auth";
import { canSeeFamilyReport, REPORT_TYPES, type ReportType } from "@/lib/reports";

export const metadata: Metadata = { title: "Relatórios" };

const DESCRIPTIONS: Record<ReportType, string> = {
  evento: "Famílias e pessoas atendidas, itens entregues por área e categoria, doações do dia.",
  periodo: "Entradas, entregas, doados e descartes entre duas datas. Para prestar contas.",
  estoque: "Saldo por categoria e variante, com o que está abaixo do mínimo.",
  familias: "O que cada família recebeu no período e quem ficou sem atendimento.",
  satisfacao: "Respostas da pesquisa por evento: nota média, cada pergunta e as frases das pessoas.",
};

export default function ReportsPage() {
  return (
    <>
      <PageHeader title="Relatórios" description="Todos podem ser baixados em planilha do Excel (.xlsx)." />
      <Suspense fallback={<Loading />}>
        <ReportList />
      </Suspense>
    </>
  );
}

async function ReportList() {
  const user = await requireReports();
  const types = (Object.keys(REPORT_TYPES) as ReportType[]).filter(
    (t) => t !== "familias" || canSeeFamilyReport(user),
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {types.map((t) => (
        <Link key={t} href={`/relatorios/${t}`}>
          <Card className="h-full hover:border-brand-600">
            <h2 className="font-medium">{REPORT_TYPES[t]}</h2>
            <p className="mt-2 text-sm text-stone-600">{DESCRIPTIONS[t]}</p>
          </Card>
        </Link>
      ))}
    </div>
  );
}
