import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge, Button, ButtonLink, Card, Loading, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/auth";
import { AREA_LABELS, parseStockArea, SIZE_TYPE_LABELS, stockAreaSlug } from "@/lib/constants";
import { countItemsByCategory, listCategories } from "@/lib/data/stock";
import { createCategory, deleteCategory, setCategoryActive, setCategoryMinStock, updateCategory } from "../../actions";
import { CategoryEdit, CategoryForm } from "./category-form";
import { MinStockForm } from "./min-stock-form";

export const metadata: Metadata = { title: "Categorias" };

export default function CategoriesPage(props: PageProps<"/estoque/[area]/categorias">) {
  return (
    <Suspense fallback={<Loading />}>
      <Categories {...props} />
    </Suspense>
  );
}

async function Categories({ params }: PageProps<"/estoque/[area]/categorias">) {
  const area = parseStockArea((await params).area);
  if (!area) notFound();
  await requireArea(area, { coordinator: true });
  const [list, itemCount] = await Promise.all([
    listCategories(area, { includeInactive: true }),
    countItemsByCategory(area),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Categorias — ${AREA_LABELS[area]}`}
        description="Os tipos de item que a área recebe. Com estoque mínimo, o estoque avisa quando está acabando. Desativar só esconde das novas doações. Errou o nome ou o tamanho? Use Editar."
        actions={
          <ButtonLink href={`/estoque/${stockAreaSlug(area)}`} variant="secondary">
            Voltar ao estoque
          </ButtonLink>
        }
      />
      <Card>
        <CategoryForm action={createCategory.bind(null, area)} />
      </Card>
      <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
        {list.length === 0 && <li className="px-4 py-3 text-stone-600">Nenhuma categoria ainda.</li>}
        {list.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-medium">
                {c.name} {!c.active && <Badge>Desativada</Badge>}
              </p>
              <p className="text-sm text-stone-600">{SIZE_TYPE_LABELS[c.sizeType]}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <MinStockForm action={setCategoryMinStock.bind(null, area, c.id)} value={c.minStock} />
              <form action={setCategoryActive.bind(null, area, c.id, !c.active)}>
                <Button type="submit" variant="secondary">
                  {c.active ? "Desativar" : "Reativar"}
                </Button>
              </form>
            </div>
            <CategoryEdit
              action={updateCategory.bind(null, area, c.id)}
              deleteAction={itemCount.has(c.id) ? undefined : deleteCategory.bind(null, area, c.id)}
              name={c.name}
              sizeType={c.sizeType}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
