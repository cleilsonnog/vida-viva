"use client";

import { useState, useTransition } from "react";
import { suggestLogin } from "@/app/(app)/voluntarios/actions";

// "Não tem e-mail?": preenche o campo com um login interno livre (nome.sobrenome@vidaviva.local)
// a partir do nome digitado. O campo continua editável.
export function InternalLoginButton({ nameId, emailId }: { nameId: string; emailId: string }) {
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<string | null>(null);

  function fill() {
    const name = (document.getElementById(nameId) as HTMLInputElement | null)?.value ?? "";
    if (!name.trim()) {
      setNote("Digite o nome primeiro.");
      return;
    }
    startTransition(async () => {
      const email = await suggestLogin(name);
      const input = document.getElementById(emailId) as HTMLInputElement | null;
      if (!email || !input) {
        setNote("Não deu para sugerir. Digite um login no formato nome.sobrenome@vidaviva.local.");
        return;
      }
      input.value = email;
      setNote(`Login: ${email.split("@")[0]} (pode entrar só com isso). Anote junto com a senha temporária.`);
    });
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={fill}
        disabled={pending}
        className="min-h-11 text-sm font-medium text-brand-800 underline underline-offset-2 hover:text-brand-900 disabled:opacity-60"
      >
        {pending ? "Gerando…" : "Não tem e-mail? Gerar um login"}
      </button>
      {note && <p className="text-sm text-stone-600">{note}</p>}
    </div>
  );
}
