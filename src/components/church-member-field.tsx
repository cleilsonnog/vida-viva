import { CHURCH_MEMBER_TEXT } from "@/lib/constants";

// Caixa "Membro da igreja" do cadastro e da "Editar ficha" (só equipe de Cadastro).
// A marca é a declaração e a autorização da pessoa: por isso o texto inteiro fica à vista.
export function ChurchMemberField({ defaultChecked = false }: { defaultChecked?: boolean }) {
  return (
    <label className="flex items-start gap-3 rounded-lg bg-white p-3 text-sm">
      <input type="checkbox" name="churchMember" defaultChecked={defaultChecked} className="mt-0.5 size-5 accent-brand-700" />
      <span>
        <span className="font-medium">Membro da igreja</span>
        <span className="block text-stone-600">{CHURCH_MEMBER_TEXT}</span>
        <span className="block text-stone-500">Deixe desmarcado para visitante. Na dúvida, não marque.</span>
      </span>
    </label>
  );
}
