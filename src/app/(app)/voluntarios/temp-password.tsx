"use client";

import { Check, Copy, KeyRound, MessageCircle } from "lucide-react";
import { useState } from "react";
import { isInternalEmail } from "@/lib/login";

// Mostrada uma única vez: depois disso só o voluntário sabe a senha dele.
// `phone` (dígitos com DDD): abre o WhatsApp direto na conversa da pessoa; sem ele, o WhatsApp pede o contato.
export function TempPassword({ email, password, phone }: { email: string; password: string; phone?: string | null }) {
  const [copied, setCopied] = useState(false);
  // Login interno (sem e-mail): a pessoa entra só com "nome.sobrenome".
  const login = isInternalEmail(email) ? email.split("@")[0] : email;
  // Só aparece depois de salvar (no navegador), então o endereço do site já é conhecido.
  // O link preenche só o login: a senha NUNCA vai no endereço (fica no histórico e nos registros).
  const link = `${typeof window === "undefined" ? "" : window.location.origin}/login?u=${encodeURIComponent(login)}`;
  const text = [
    "Seu acesso ao Vida Viva (ação social da Igreja Semeando Família):",
    `Entre por este link: ${link}`,
    `${login === email ? "E-mail" : "Login"}: ${login}`,
    `Senha temporária: ${password}`,
    "No primeiro acesso você vai criar a sua própria senha. Não repasse esta mensagem.",
  ].join("\n");
  const whatsapp = `https://wa.me/${phone ? `55${phone}` : ""}?text=${encodeURIComponent(text)}`;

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
      <div className="flex flex-wrap gap-2">
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-700 px-4 font-medium text-white hover:bg-brand-800"
        >
          <MessageCircle className="size-4" />
          {phone ? "Enviar por WhatsApp" : "Enviar por WhatsApp (escolher contato)"}
        </a>
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 font-medium text-stone-800 hover:bg-stone-50"
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "Copiado" : "Copiar mensagem"}
        </button>
      </div>
    </div>
  );
}
