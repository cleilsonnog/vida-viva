"use client";

import { ErrorScreen } from "@/components/error-screen";

// Login, impressões e erro no próprio layout com menu.
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex flex-1 items-center justify-center">
      <ErrorScreen error={error} retry={retry} />
    </main>
  );
}
