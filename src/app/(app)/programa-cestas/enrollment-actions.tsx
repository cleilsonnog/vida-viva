import { Button } from "@/components/ui";
import { ENROLLMENT_TRANSITIONS, type EnrollmentStatus } from "@/lib/constants";
import { setEnrollmentStatus } from "./actions";

// Botões de mudança de status (só aparecem para coordenador). Usado na lista e na ficha da família.
export function EnrollmentActions({ id, status }: { id: string; status: EnrollmentStatus }) {
  const transitions = ENROLLMENT_TRANSITIONS[status];
  if (transitions.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {transitions.map((t) => (
        <form key={t.to} action={setEnrollmentStatus.bind(null, id, t.to)}>
          <Button type="submit" variant={t.to === "ATIVA" ? "primary" : "secondary"}>
            {t.label}
          </Button>
        </form>
      ))}
    </div>
  );
}
