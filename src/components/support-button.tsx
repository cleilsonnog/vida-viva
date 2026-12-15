"use client";

import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";

// Telas com barra fixa embaixo (o botão cobriria o "Registrar"): ali ele não aparece.
// Telas com barra fixa embaixo (o botão cobriria a ação principal).
const HIDDEN = /\/barracas\/[^/]+\/(saida|devolucao|contador)$|\/estoque\/[^/]+\/entrega$/;

// Botão flutuante de WhatsApp para dúvida ou sugestão. A mensagem já vai com o nome de quem
// escreve e a tela onde estava, para quem recebe entender sem perguntar.
export function SupportButton({ phone, userName }: { phone: string; userName: string }) {
  const pathname = usePathname();
  if (HIDDEN.test(pathname)) return null;

  const base = `https://wa.me/${phone}`;
  function fillMessage(e: MouseEvent<HTMLAnchorElement>) {
    // O título da aba ("Barracas · Vida Viva") só existe no navegador: monta na hora do toque.
    const screen = document.title.split(/\s[|·—-]\s/)[0] || pathname;
    const text = `Olá! Aqui é ${userName}, do Vida Viva.\nTela: ${screen}\n\nMinha dúvida ou sugestão: `;
    e.currentTarget.href = `${base}?text=${encodeURIComponent(text)}`;
  }

  return (
    <a
      href={base}
      onClick={fillMessage}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Enviar dúvida ou sugestão pelo WhatsApp"
      title="Dúvida ou sugestão? Fale pelo WhatsApp"
      className="fixed right-4 bottom-4 z-40 inline-flex size-14 items-center justify-center gap-2 rounded-full bg-[#25d366] text-white shadow-lg transition-transform hover:scale-105 focus-visible:ring-4 focus-visible:ring-[#25d366]/40 focus-visible:outline-none md:size-auto md:px-5 md:py-3 print:hidden"
    >
      <svg viewBox="0 0 24 24" aria-hidden className="size-7 fill-current md:size-6">
        <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.57.93.95-3.48-.22-.36A9.43 9.43 0 0 1 2.6 12.05c0-5.2 4.24-9.44 9.46-9.44 2.52 0 4.9.99 6.68 2.77a9.38 9.38 0 0 1 2.76 6.68c0 5.21-4.24 9.44-9.45 9.44m8.04-17.48A11.3 11.3 0 0 0 12.05.7C5.79.7.69 5.79.69 12.05c0 2 .52 3.95 1.52 5.67L.6 23.3l5.72-1.5a11.3 11.3 0 0 0 5.72 1.46h.01c6.26 0 11.36-5.1 11.36-11.36 0-3.03-1.18-5.89-3.32-8.03" />
      </svg>
      <span className="hidden font-medium md:inline">Dúvida ou sugestão?</span>
    </a>
  );
}
