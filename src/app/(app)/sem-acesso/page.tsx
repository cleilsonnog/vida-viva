import { ButtonLink, Card } from "@/components/ui";

export default function NoAccessPage() {
  return (
    <Card className="mx-auto max-w-md text-center">
      <h1 className="text-xl font-semibold">Sem acesso a esta área</h1>
      <p className="mt-2 text-stone-600">
        Seu usuário não tem permissão para esta tela. Se precisar, peça para a coordenação incluir
        você na área.
      </p>
      <ButtonLink href="/" variant="secondary" className="mt-4">
        Voltar ao início
      </ButtonLink>
    </Card>
  );
}
