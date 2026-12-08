import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { PrintButton } from "@/components/print-button";
import { ButtonLink, Loading } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import {
  AGE_GROUP_LABELS,
  AREA_LABELS,
  CONSENT_TEXT,
  ITEM_GENDER_LABELS,
  RELATIONSHIP_LABELS,
  parseServiceArea,
  parseStockArea,
  type ServiceArea,
  type StockArea,
} from "@/lib/constants";
import { getActiveEvent } from "@/lib/data/events";
import { listServiceTypes } from "@/lib/data/services";
import { listCategories } from "@/lib/data/stock";
import { eventLabel, formatDate } from "@/lib/text";

export const metadata: Metadata = { title: "Imprimir folha" };

// Folhas em branco do plano C (sistema ou internet fora do ar no dia): os mesmos campos e a mesma
// ordem das telas, para digitar depois sem pensar. Listas (categorias, tipos de atendimento) vêm do banco.
const SHEETS = ["cadastro", "presenca", "entregas", "doacoes", "atendimentos"] as const;
type Sheet = (typeof SHEETS)[number];

export default function PrintSheetPage(props: PageProps<"/imprimir/folhas/[tipo]">) {
  return (
    <Suspense fallback={<Loading />}>
      <PrintSheet {...props} />
    </Suspense>
  );
}

async function PrintSheet({ params, searchParams }: PageProps<"/imprimir/folhas/[tipo]">) {
  const [{ tipo }, query] = await Promise.all([params, searchParams]);
  if (!(SHEETS as readonly string[]).includes(tipo)) notFound();
  const sheet = tipo as Sheet;
  const areaSlug = typeof query.area === "string" ? query.area : "";
  const stockArea = parseStockArea(areaSlug);
  const serviceArea = parseServiceArea(areaSlug);
  if ((sheet === "entregas" || sheet === "doacoes") && !stockArea) notFound();
  if (sheet === "atendimentos" && !serviceArea) notFound();

  const [, event] = await Promise.all([requireUser(), getActiveEvent()]);
  const eventLine = event ? `${eventLabel(event.name)} · ${formatDate(event.date)}` : "Evento: __________________ Data: ___/___/______";

  let body: ReactNode;
  let landscape = false;
  if (sheet === "cadastro") body = <RegistrationSheet eventLine={eventLine} />;
  else if (sheet === "presenca") body = <AttendanceSheet eventLine={eventLine} />;
  else if (sheet === "entregas") {
    landscape = true;
    body = <DeliverySheet area={stockArea!} eventLine={eventLine} categories={await categoryNames(stockArea!)} />;
  } else if (sheet === "doacoes") {
    body = <DonationSheet area={stockArea!} categories={await categoryNames(stockArea!)} />;
  } else {
    landscape = true;
    const types = (await listServiceTypes(serviceArea!)).map((t) => t.name);
    body = <ServiceSheet area={serviceArea!} eventLine={eventLine} types={types} />;
  }

  return (
    <div
      className={`mx-auto w-full bg-white p-6 text-stone-900 print:max-w-none print:p-0 ${landscape ? "max-w-6xl" : "max-w-3xl"}`}
    >
      <style>{`@page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 9mm 10mm; }`}</style>
      <div className="mb-6 space-y-2 print:hidden">
        <div className="flex flex-wrap gap-2">
          <PrintButton />
          <ButtonLink href="/folhas" variant="secondary">
            Voltar
          </ButtonLink>
        </div>
        <p className="text-sm text-stone-600">Imprima quantas cópias precisar. Cada folha cabe numa página A4.</p>
      </div>
      {body}
    </div>
  );
}

async function categoryNames(area: StockArea) {
  return (await listCategories(area)).map((c) => c.name);
}

// ---------- peças comuns ----------

function Header({ title, subtitle, right }: { title: string; subtitle: string; right?: ReactNode }) {
  return (
    <header className="mb-2 flex items-center justify-between gap-4 border-b-2 border-stone-800 pb-1.5">
      <div>
        <h1 className="text-[17px] font-bold">{title}</h1>
        <p className="text-[11px] text-stone-600">{subtitle}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {right}
        <Image src="/brand/semeando-familia.png" alt="Igreja Semeando Família" width={634} height={226} className="h-auto w-24" />
      </div>
    </header>
  );
}

function Box() {
  return <span className="inline-block size-[3.6mm] shrink-0 border border-stone-700 align-middle" aria-hidden />;
}

// Rótulo + linha para escrever.
function Line({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div className={`flex min-w-0 items-end gap-1.5 ${className}`}>
      <span className="shrink-0 whitespace-nowrap">{label}</span>
      <span className="h-[7.5mm] min-w-[10mm] flex-1 border-b border-stone-500" />
    </div>
  );
}

function Legend({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <p className="text-[10.5px] leading-snug text-stone-700">
      <strong>{title}:</strong> {items.join(" · ")}
    </p>
  );
}

function Privacy({ extra, check = true }: { extra?: string; check?: boolean }) {
  return (
    <p className="mt-2 text-[9.5px] text-stone-500">
      Contém dados pessoais (LGPD). Depois de digitar, {check ? "marque a coluna ✓ de cada linha e " : ""}entregue a folha
      à coordenação, que guarda em local fechado ou destrói. {extra}
    </p>
  );
}

// Tabela de linhas em branco; `width` em mm (o que não tem largura divide o resto).
function BlankTable({
  columns,
  rows,
  rowHeight,
}: {
  columns: { label: ReactNode; width?: number }[];
  rows: number;
  rowHeight: number;
}) {
  return (
    <table className="w-full table-fixed border-collapse text-[11px]">
      <colgroup>
        {columns.map((c, i) => (
          <col key={i} style={c.width ? { width: `${c.width}mm` } : undefined} />
        ))}
      </colgroup>
      <thead>
        <tr>
          {columns.map((c, i) => (
            <th key={i} className="border border-stone-600 bg-stone-100 px-1 py-0.5 text-left align-bottom font-semibold leading-tight">
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }, (_, r) => (
          <tr key={r} style={{ height: `${rowHeight}mm` }}>
            {columns.map((_, i) => (
              <td key={i} className="border border-stone-500 px-1 align-top text-[9px] text-stone-400">
                {i === 0 ? r + 1 : null}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const CHECK = { label: "✓", width: 7 };

// ---------- ficha de cadastro (uma família por folha) ----------

function RegistrationSheet({ eventLine }: { eventLine: string }) {
  const relationships = Object.entries(RELATIONSHIP_LABELS)
    .filter(([k]) => k !== "RESPONSAVEL")
    .map(([, v]) => v);
  return (
    <section className="text-[12px] leading-snug">
      <Header
        title="Ficha de cadastro · Vida Viva"
        subtitle={`${eventLine} · * obrigatório`}
        right={
          <div className="rounded border-2 border-stone-800 px-2 py-1 text-center text-[10px] leading-tight">
            Nº da ficha
            <span className="block h-[7mm] w-[24mm]" />
            <span className="text-stone-500">(o sistema dá ao digitar)</span>
          </div>
        }
      />

      <h2 className="mt-1 text-[13px] font-bold">Responsável</h2>
      <div className="grid gap-x-4 gap-y-1">
        <Line label="Nome completo *" />
        <div className="grid grid-cols-[1.1fr_1.1fr_1.4fr] gap-x-4">
          <Line label="Nascimento * ___/___/______" className="[&>span:last-child]:hidden" />
          <div className="flex items-end gap-2 whitespace-nowrap pb-0.5">
            Gênero *
            <span className="inline-flex items-center gap-1">
              <Box /> Feminino
            </span>
            <span className="inline-flex items-center gap-1">
              <Box /> Masculino
            </span>
          </div>
          <Line label="Telefone (WhatsApp)" />
        </div>
        <div className="grid grid-cols-2 gap-x-4">
          <Line label="CPF" />
          <Line label="RG" />
        </div>
        <div className="grid grid-cols-3 gap-x-4">
          <Line label="Camisa" />
          <Line label="Calça" />
          <Line label="Calçado" />
        </div>
      </div>

      <h2 className="mt-2 text-[13px] font-bold">Endereço</h2>
      <div className="grid gap-y-1">
        <div className="grid grid-cols-[1fr_1fr] gap-x-4">
          <Line label="Bairro *" />
          <Line label="Cidade" />
        </div>
        <div className="grid grid-cols-[3fr_1fr] gap-x-4">
          <Line label="Rua" />
          <Line label="Nº (ou S/N)" />
        </div>
        <Line label="Ponto de referência" />
      </div>

      <h2 className="mt-2 text-[13px] font-bold">Outras pessoas da casa</h2>
      <Legend title="Parentesco" items={relationships} />
      <table className="mt-1 w-full table-fixed border-collapse text-[10.5px]">
        <colgroup>
          <col style={{ width: "6mm" }} />
          <col />
          <col style={{ width: "26mm" }} />
          <col style={{ width: "27mm" }} />
          <col style={{ width: "17mm" }} />
        </colgroup>
        <thead>
          <tr className="bg-stone-100 text-left">
            <th className="border border-stone-600 px-1" />
            <th className="border border-stone-600 px-1">Nome completo *</th>
            <th className="border border-stone-600 px-1">Parentesco</th>
            <th className="border border-stone-600 px-1">Nascimento *</th>
            <th className="border border-stone-600 px-1">Gênero *</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 7 }, (_, i) => (
            <PersonRows key={i} n={i + 2} />
          ))}
        </tbody>
      </table>

      <div className="mt-2 flex items-start gap-2 rounded border border-stone-400 p-1.5 text-[11px]">
        <Box />
        <span>{CONSENT_TEXT}</span>
      </div>

      <div className="mt-2 grid grid-cols-[1.2fr_1fr] gap-x-4 text-[11px]">
        <Line label="Quantas pessoas da família vieram hoje?" />
        <Line label="Cadastrado por" />
      </div>
      <Privacy check={false} extra="Ao digitar, escreva o nº da ficha no quadro do topo e avise a família." />
    </section>
  );
}

// Duas linhas por pessoa: dados principais e, embaixo, documentos e tamanhos (só no cadastro completo).
function PersonRows({ n }: { n: number }) {
  const cell = "border border-stone-500 px-1";
  return (
    <>
      <tr className="h-[8.5mm]">
        <td rowSpan={2} className={`${cell} text-center align-middle text-stone-500`}>
          {n}
        </td>
        <td className={cell} />
        <td className={cell} />
        <td className={`${cell} text-center text-stone-400`}>___/___/______</td>
        <td className={`${cell} text-[10px]`}>
          <span className="inline-flex items-center gap-0.5">
            <Box /> F
          </span>{" "}
          <span className="inline-flex items-center gap-0.5">
            <Box /> M
          </span>
        </td>
      </tr>
      <tr className="h-[7.5mm] text-[9.5px] text-stone-500">
        <td colSpan={4} className={`${cell} align-top`}>
          <div className="grid grid-cols-[1.3fr_1.1fr_0.7fr_0.7fr_0.7fr]">
            <span>CPF</span>
            <span>RG</span>
            <span>Camisa</span>
            <span>Calça</span>
            <span>Calçado</span>
          </div>
        </td>
      </tr>
    </>
  );
}

// ---------- presença (recepção) ----------

function AttendanceSheet({ eventLine }: { eventLine: string }) {
  return (
    <section>
      <Header
        title="Presença · Recepção"
        subtitle={`${eventLine} · Folha nº ____ · Recepção: ______________________`}
      />
      <p className="mb-1.5 text-[11px] text-stone-700">
        Uma linha por família. Sem o nº da ficha, escreva o nome do responsável e o telefone (para achar a ficha ao
        digitar). Família nova, sem cadastro: faça a ficha de cadastro.
      </p>
      <BlankTable
        rowHeight={9}
        rows={25}
        columns={[
          { label: "", width: 7 },
          { label: "Nº da ficha", width: 24 },
          { label: "Nome do responsável (se não tiver o nº)" },
          { label: "Telefone", width: 34 },
          { label: "Pessoas que vieram", width: 22 },
          CHECK,
        ]}
      />
      <Privacy />
    </section>
  );
}

// ---------- entregas (Roupas, Kids, Cestas) ----------

function DeliverySheet({ area, eventLine, categories }: { area: StockArea; eventLine: string; categories: string[] }) {
  const header = (
    <Header
      title={`Entregas · ${AREA_LABELS[area]}`}
      subtitle={`${eventLine} · Folha nº ____ · Voluntário(a): ______________________`}
    />
  );
  if (area === "CESTAS") {
    return (
      <section>
        {header}
        <p className="mb-1.5 text-[11px] text-stone-700">
          Uma linha por família (uma cesta por família por mês). Família sem inscrição ativa no programa: só o
          coordenador de Cestas libera, com o motivo.
        </p>
        <BlankTable
          rowHeight={10}
          rows={14}
          columns={[
            { label: "", width: 7 },
            { label: "Nº da ficha", width: 24 },
            { label: "Nome do responsável (se não tiver o nº)" },
            { label: "Telefone", width: 34 },
            { label: "Sem inscrição ativa: liberado por (coordenador) e motivo", width: 80 },
            CHECK,
          ]}
        />
        <Privacy extra="Ao digitar, use “Entregar cesta” com o evento ainda ativo." />
      </section>
    );
  }
  return (
    <section>
      {header}
      <Legend title="Categorias" items={categories} />
      <p className="mb-1.5 text-[11px] text-stone-700">
        Uma linha por entrega. “Para quem” em branco = entrega para a família toda. Escreva cada peça assim:{" "}
        <em>categoria, tamanho e quantidade</em> (ex.: Calça M ×2; Camiseta 8 ×1). Passou do limite: só o coordenador
        libera, com o motivo.
      </p>
      <BlankTable
        rowHeight={11}
        rows={12}
        columns={[
          { label: "", width: 7 },
          { label: "Nº da ficha", width: 20 },
          { label: "Responsável (se não tiver o nº)", width: 46 },
          { label: "Para quem (pessoa)", width: 40 },
          { label: "Itens: categoria, tamanho e quantidade" },
          { label: "Acima do limite: liberado por e motivo", width: 46 },
          CHECK,
        ]}
      />
      <Privacy extra="Ao digitar (Entregar, com o evento ainda ativo), o que passar do limite precisa da liberação do coordenador." />
    </section>
  );
}

// ---------- doações recebidas ----------

function DonationSheet({ area, categories }: { area: StockArea; categories: string[] }) {
  const simple = area === "CESTAS";
  return (
    <section className="text-[12px]">
      <Header title={`Doações recebidas · ${AREA_LABELS[area]}`} subtitle="Um lote por folha (uma entrega de doação, de um doador)" />
      <div className="mb-2 grid gap-y-1">
        <div className="grid grid-cols-[1fr_2fr] gap-x-4">
          <Line label="Recebida em ___/___/______" className="[&>span:last-child]:hidden" />
          <Line label="Doador (opcional)" />
        </div>
        <Line label="Observações" />
      </div>
      <Legend title="Categorias" items={categories} />
      {!simple && (
        <>
          <Legend title="Gênero" items={Object.values(ITEM_GENDER_LABELS)} />
          <Legend title="Faixa etária" items={Object.values(AGE_GROUP_LABELS)} />
        </>
      )}
      <div className="mt-1.5">
        <BlankTable
          rowHeight={8.5}
          rows={simple ? 22 : 25}
          columns={
            simple
              ? [{ label: "", width: 7 }, { label: "Categoria" }, { label: "Quantidade", width: 28 }]
              : [
                  { label: "", width: 7 },
                  { label: "Categoria" },
                  { label: "Gênero", width: 24 },
                  { label: "Faixa etária", width: 30 },
                  { label: "Tamanho", width: 22 },
                  { label: "Quantidade", width: 22 },
                ]
          }
        />
      </div>
      <p className="mt-2 text-[10px] text-stone-500">
        Recebida por: ______________________ · Digitada em “Registrar doação” <Box /> por: ______________________
      </p>
    </section>
  );
}

// ---------- atendimentos (Saúde, Jurídico, Beleza, Social) ----------

function ServiceSheet({ area, eventLine, types }: { area: ServiceArea; eventLine: string; types: string[] }) {
  const social = area === "SOCIAL";
  return (
    <section>
      <Header
        title={`Atendimentos · ${AREA_LABELS[area]}`}
        subtitle={`${eventLine} · Folha nº ____ · Voluntário(a): ______________________`}
      />
      <Legend title="Tipo de serviço (escreva o número)" items={types.map((t, i) => `${i + 1} ${t}`)} />
      <p className="mb-1.5 mt-0.5 text-[11px] text-stone-700">
        Uma linha por pessoa atendida. A observação é sigilosa: no sistema, só a área lê.
        {social && " O motivo da indicação às cestas não é sigiloso: Acompanhamento e Cestas também leem."}
      </p>
      <BlankTable
        rowHeight={12}
        rows={12}
        columns={[
          { label: "", width: 7 },
          { label: "Nº da ficha", width: 20 },
          { label: "Responsável (se não tiver o nº)", width: 46 },
          { label: "Quem foi atendido *", width: 46 },
          { label: "Tipo (nº)", width: 16 },
          { label: "Observação (sigilosa)" },
          ...(social ? [{ label: "Indicou às cestas? Motivo da indicação", width: 56 }] : []),
          CHECK,
        ]}
      />
      <Privacy extra="Esta folha tem observações sigilosas: fica com a área e é destruída depois de digitada." />
    </section>
  );
}
