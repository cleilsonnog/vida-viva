"use client";

import { ErrorScreen } from "@/components/error-screen";
import "./globals.css";

// Erro no layout raiz: substitui o documento inteiro, por isso tem <html> e <body> próprios.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="pt-BR">
      <body className="flex min-h-screen items-center justify-center font-sans antialiased">
        <title>Erro · Vida Viva</title>
        <ErrorScreen error={error} retry={retry} />
      </body>
    </html>
  );
}
