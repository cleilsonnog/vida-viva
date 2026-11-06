import { Field, Input } from "@/components/ui";
import { BENEFIT_KEYS, GOVERNMENT_BENEFITS, splitBenefits } from "@/lib/benefits";

// Caixas grandes (toque fácil no celular) para os benefícios mais comuns + "Outro" livre.
export function BenefitsField({
  defaultValue,
  errors,
  className = "",
}: {
  defaultValue?: string | null;
  errors?: Record<string, string[] | undefined>;
  className?: string;
}) {
  const current = splitBenefits(defaultValue ?? null);

  return (
    <fieldset className={`space-y-3 ${className}`}>
      <legend className="text-sm font-medium text-stone-700">Benefícios do governo</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {BENEFIT_KEYS.map((key) => {
          const b: { label: string; hint?: string } = GOVERNMENT_BENEFITS[key];
          return (
            <label
              key={key}
              className="flex min-h-11 items-start gap-3 rounded-lg border border-stone-200 px-3 py-2 text-sm has-checked:border-brand-600 has-checked:bg-brand-50"
            >
              <input
                type="checkbox"
                name="benefits"
                value={key}
                defaultChecked={current.keys.includes(key)}
                className="mt-0.5 size-5 shrink-0 accent-brand-700"
              />
              <span>
                {b.label}
                {b.hint && <span className="block text-xs text-stone-500">{b.hint}</span>}
              </span>
            </label>
          );
        })}
      </div>
      {errors?.benefits && <p className="text-sm text-red-700">{errors.benefits[0]}</p>}
      <Field label="Outro benefício" htmlFor="benefitsOther" errors={errors?.benefitsOther}>
        <Input id="benefitsOther" name="benefitsOther" defaultValue={current.other} />
      </Field>
    </fieldset>
  );
}
