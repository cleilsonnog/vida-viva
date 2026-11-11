import { BenefitsField } from "@/components/benefits-field";
import { Card, Field, Select, Textarea } from "@/components/ui";
import { HOUSING_LABELS, INCOME_LABELS } from "@/lib/constants";

export type SocialValues = {
  incomeRange: keyof typeof INCOME_LABELS | null;
  housing: keyof typeof HOUSING_LABELS | null;
  governmentBenefits: string | null;
  socialNotes: string | null;
};

// Situação social da família: o mesmo bloco na edição da ficha e no Espaço Social.
export function SocialFields({
  values,
  errors = {},
  description,
}: {
  values: SocialValues;
  errors?: Record<string, string[] | undefined>;
  description?: string;
}) {
  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-medium">Situação social</h2>
      <p className="text-sm text-stone-600">
        {description ?? "Visível apenas para as equipes de Acompanhamento e do Espaço Social."}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Renda familiar" htmlFor="incomeRange">
          <Select
            id="incomeRange"
            name="incomeRange"
            options={INCOME_LABELS}
            defaultValue={values.incomeRange ?? "NAO_INFORMADO"}
          />
        </Field>
        <Field label="Moradia" htmlFor="housing">
          <Select id="housing" name="housing" options={HOUSING_LABELS} placeholder="—" defaultValue={values.housing ?? ""} />
        </Field>
        <BenefitsField defaultValue={values.governmentBenefits} errors={errors} className="sm:col-span-2" />
        <Field label="Observações sociais" htmlFor="socialNotes" errors={errors.socialNotes} className="sm:col-span-2">
          <Textarea id="socialNotes" name="socialNotes" rows={5} defaultValue={values.socialNotes ?? ""} />
        </Field>
      </div>
    </Card>
  );
}
