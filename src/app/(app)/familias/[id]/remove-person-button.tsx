"use client";

import { useTransition } from "react";
import { removePerson } from "../actions";

export function RemovePersonButton({
  familyId,
  personId,
  name,
}: {
  familyId: string;
  personId: string;
  name: string;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      className="text-red-700 underline disabled:opacity-50"
      onClick={() => {
        if (!confirm(`Remover ${name} desta família?`)) return;
        startTransition(async () => {
          const result = await removePerson(familyId, personId);
          if (result?.message && !result.ok) alert(result.message);
        });
      }}
    >
      Remover
    </button>
  );
}
