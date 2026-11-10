"use client";

import { Check, Copy, KeyRound } from "lucide-react";
import { useState } from "react";
import { isInternalEmail } from "@/lib/login";

// Mostrada uma única vez: depois disso só o voluntário sabe a senha dele.
export function TempPassword({ email, password }: { email: string; password: string }) {
  const [copied, setCopied] = useState(false);
  // Login interno (sem e-mail): a pessoa entra só com "nome.sobrenome".
  const login = isInternalEmail(email) ? email.split("@")[0] : email;
  const text = `Acesso ao Vida Viva\n${login === email ? "E-mail" : "Login"}: ${login}\nSenha temporária: ${password}\nNo primeiro acesso você vai criar a sua senha.`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div role="status" className="space-y-3 rounded-xl border border-brand-200 bg-brand-50 p-4">
      <p className="flex items-center gap-2 font-medium text-brand-900">
        <KeyRound className="size-4" /> Senha temporária de {login}
      </p>
      <p className="rounded-lg bg-white px-3 py-2 font-mono text-xl tracking-wide text-stone-900">{password}</p>
      <p className="text-sm text-brand-900">
        Repasse ao voluntário agora: ela não aparece de novo. No primeiro acesso ele cria a senha dele, e esta deixa
        de valer.
      </p>
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-700 px-4 font-medium text-white hover:bg-brand-800"
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        {copied ? "Copiado" : "Copiar mensagem para enviar"}
      </button>
    </div>
  );
}
