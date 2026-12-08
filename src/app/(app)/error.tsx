"use client";

import { ErrorScreen } from "@/components/error-screen";

// Erro numa página com menu: o menu continua, só o conteúdo vira a tela de erro.
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} />;
}
