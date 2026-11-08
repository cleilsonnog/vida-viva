import { Suspense } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { SupportButton } from "@/components/support-button";
import { Separator } from "@/components/shadcn/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/shadcn/sidebar";
import { hasArea, reportAreas, requireUser } from "@/lib/auth";
import { AREAS } from "@/lib/constants";
import { getActiveEvent } from "@/lib/data/events";
import { formatDate } from "@/lib/text";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider>
      <Suspense>
        <SidebarLoader />
      </Suspense>
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
          <Suspense>
            <EventBadge />
          </Suspense>
        </header>
        {/* Folga embaixo para o botão de WhatsApp não cobrir o fim da página. */}
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 md:p-6 md:pb-24">{children}</main>
      </SidebarInset>
      <Suspense>
        <SupportLoader />
      </Suspense>
    </SidebarProvider>
  );
}

async function SidebarLoader() {
  const user = await requireUser();
  return (
    <AppSidebar
      user={{
        name: user.name,
        isAdmin: user.isAdmin,
        canSeeReports: reportAreas(user).length > 0,
        areas: AREAS.filter((a) => hasArea(user, a)).map((area) => ({
          area,
          role: user.isAdmin || user.areas.some((x) => x.area === area && x.role === "COORDENADOR") ? "COORDENADOR" : "VOLUNTARIO",
        })),
      }}
    />
  );
}

async function EventBadge() {
  await requireUser();
  const event = await getActiveEvent();
  if (!event) return <span className="text-sm text-muted-foreground">Nenhum evento ativo</span>;
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm">
      <span className="relative flex size-2.5 shrink-0">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand-500 opacity-60" />
        <span className="relative inline-flex size-2.5 rounded-full bg-brand-600" />
      </span>
      <span className="truncate">
        <span className="font-medium">{event.name}</span>
        <span className="text-muted-foreground"> · {formatDate(event.date)}</span>
      </span>
    </span>
  );
}

// WhatsApp de quem recebe as dúvidas: SUPPORT_WHATSAPP no ambiente (só dígitos, com 55 e DDD).
// Sem ele, o botão não aparece.
async function SupportLoader() {
  // Usuário antes do ambiente: a leitura fica no pedido, não congelada no build.
  const user = await requireUser();
  const phone = (process.env.SUPPORT_WHATSAPP ?? "").replace(/\D/g, "");
  if (phone.length < 12 || phone.length > 13) return null;
  return <SupportButton phone={phone} userName={user.name.split(" ")[0]} />;
}
