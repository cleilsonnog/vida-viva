import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { AREA_LABELS, parseStockArea, SIZE_TYPE_LABELS, stockAreaSlug } from "@/lib/constants";
import { listCategories } from "@/lib/data/stock";
import { IMPORT_COLUMNS, IMPORT_MAX_ROWS } from "@/lib/stock-import";
import { todayIso } from "@/lib/text";
import { confirmImport, previewImport } from "../../actions";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Importar planilha" };

export default function ImportPage(props: PageProps<"/estoque/[area]/importar">) {
  return (
    <Suspense fallback={<Loading />}>
      <Import {...props} />
    </Suspense>
  );
}

async function Import({ params }: PageProps<"/estoque/[area]/importar">) {
  const area = parseStockArea((await params).area);
  if (!area) notFound();
  await requireArea(area, { coordinator: true });
  const categories = await listCategories(area);
  const slug = stockAreaSlug(area);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Importar planilha"
        description={`${AREA_LABELS[area]}: a planilha entra no estoque como um lote de doação.`}
        actions={
          <ButtonLink href={`/estoque/${slug}`} variant="secondary">
            Voltar ao estoque
          </ButtonLink>
        }
      />

      <Card className="space-y-3 text-sm text-stone-700">
        {area === "ROUPAS" ? (
          <>
            <p>
              Use a <strong>ficha de controle de estoque</strong>: uma aba por público (Feminino adulto, Masculino
              adulto, Adolescente, Infanto juvenil, Infantil, Bebê) — o nome da aba define gênero e faixa etária. Em
              cada bloco de tamanho, entra no estoque <strong>Estoque atual + Entrada − Saída</strong>; linhas em
              branco e TOTAL são ignoradas. Até {IMPORT_MAX_ROWS} linhas, em .xlsx.
            </p>
            <p>
              <a href={`/estoque/${slug}/importar/modelo`} className="font-medium text-brand-800 underline">
                Baixar a ficha em branco (.xlsx)
              </a>{" "}
              — abre no Excel ou no Google Planilhas. A planilha antiga (colunas {IMPORT_COLUMNS.join(", ")}) também
              é aceita.
            </p>
          </>
        ) : (
          <>
            <p>
              Uma linha por item, com as colunas <strong>{IMPORT_COLUMNS.join(", ")}</strong>. Só Categoria e
              Quantidade são obrigatórias; gênero e faixa etária vazios contam como Unissex e Todas as idades.
              Até {IMPORT_MAX_ROWS} linhas, em .xlsx ou .csv.
            </p>
            <p>
              <a href={`/estoque/${slug}/importar/modelo`} className="font-medium text-brand-800 underline">
                Baixar modelo (.csv)
              </a>{" "}
              — abre no Excel ou no Google Planilhas.
            </p>
          </>
        )}
        <details>
          <summary className="cursor-pointer font-medium">Categorias desta área</summary>
          <ul className="mt-2 list-disc space-y-0.5 pl-5">
            {categories.map((c) => (
              <li key={c.id}>
                {c.name} <span className="text-stone-500">— {SIZE_TYPE_LABELS[c.sizeType]}</span>
              </li>
            ))}
          </ul>
        </details>
      </Card>

      <ImportForm
        previewAction={previewImport.bind(null, area)}
        confirmAction={confirmImport.bind(null, area)}
        today={todayIso()}
      />
    </div>
  );
}
