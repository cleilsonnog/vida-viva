"use client";

import {
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  ChevronsUpDown,
  ClipboardList,
  HeartHandshake,
  HouseHeart,
  KeyRound,
  LayoutDashboard,
  MessageSquareHeart,
  LogOut,
  MonitorSmartphone,
  Printer,
  Puzzle,
  Scale,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingBasket,
  Stethoscope,
  UserCog,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type MouseEvent } from "react";
import { logout, logoutEverywhere } from "@/app/login/actions";
import { Avatar, AvatarFallback } from "@/components/shadcn/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/shadcn/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from "@/components/shadcn/sidebar";
import { AREA_COLORS, AREA_LABELS, type Area } from "@/lib/constants";

type SidebarUser = {
  name: string;
  isAdmin: boolean;
  canSeeReports: boolean;
  areas: { area: Area; role: "COORDENADOR" | "VOLUNTARIO" }[];
};

const AREA_NAV: Record<Area, { icon: LucideIcon; href: string; links: { label: string; path: string }[] }> = {
  CADASTRO: {
    icon: ClipboardList,
    href: "/familias",
    links: [
      { label: "Buscar família", path: "/familias" },
      { label: "Novo cadastro", path: "/familias/nova" },
    ],
  },
  // Visitas e ligações ficam na ficha da família; a situação social também.
  ACOMPANHAMENTO: {
    icon: HouseHeart,
    href: "/familias",
    links: [
      { label: "Buscar família", path: "/familias" },
      { label: "Programa de cestas", path: "/programa-cestas" },
    ],
  },
  ROUPAS: {
    icon: Shirt,
    href: "/estoque/roupas",
    links: [
      { label: "Estoque", path: "/estoque/roupas" },
      { label: "Entregar", path: "/estoque/roupas/entrega" },
      { label: "Registrar doação", path: "/estoque/roupas/doacao" },
    ],
  },
  KIDS: {
    icon: Puzzle,
    href: "/estoque/kids",
    links: [
      { label: "Estoque", path: "/estoque/kids" },
      { label: "Barracas (brindes)", path: "/estoque/kids/barracas" },
      { label: "Entregar", path: "/estoque/kids/entrega" },
      { label: "Registrar doação", path: "/estoque/kids/doacao" },
    ],
  },
  SAUDE: {
    icon: Stethoscope,
    href: "/atendimentos/saude",
    links: [
      { label: "Atendimentos", path: "/atendimentos/saude" },
      { label: "Registrar atendimento", path: "/atendimentos/saude/novo" },
    ],
  },
  JURIDICO: {
    icon: Scale,
    href: "/atendimentos/juridico",
    links: [
      { label: "Atendimentos", path: "/atendimentos/juridico" },
      { label: "Registrar atendimento", path: "/atendimentos/juridico/novo" },
    ],
  },
  BELEZA: {
    icon: Scissors,
    href: "/atendimentos/beleza",
    links: [
      { label: "Atendimentos", path: "/atendimentos/beleza" },
      { label: "Registrar atendimento", path: "/atendimentos/beleza/novo" },
    ],
  },
  SOCIAL: {
    icon: HeartHandshake,
    href: "/atendimentos/social",
    links: [
      { label: "Atendimentos", path: "/atendimentos/social" },
      { label: "Registrar atendimento", path: "/atendimentos/social/novo" },
    ],
  },
  CESTAS: {
    icon: ShoppingBasket,
    href: "/estoque/cestas",
    links: [
      { label: "Estoque", path: "/estoque/cestas" },
      { label: "Entregar cesta", path: "/estoque/cestas/entrega" },
      { label: "Programa (inscrições)", path: "/programa-cestas" },
      { label: "Registrar doação", path: "/estoque/cestas/doacao" },
    ],
  },
};

export function AppSidebar({ user }: { user: SidebarUser }) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();

  // No celular o menu fica por cima da página: fecha ao tocar num link (resposta imediata, mesmo
  // antes da página nova chegar) e sempre que a página muda (cobre o menu do usuário, que abre fora daqui).
  const closeOnLink = (event: MouseEvent) => {
    if (isMobile && (event.target as HTMLElement).closest("a")) setOpenMobile(false);
  };
  useEffect(() => {
    setOpenMobile(false);
  }, [pathname, setOpenMobile]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
  const initials = user.name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  const general = [
    { label: "Painel", href: "/", icon: LayoutDashboard },
    { label: "Famílias", href: "/familias", icon: Users },
    ...(user.areas.length > 0 || user.isAdmin ? [{ label: "Escala", href: "/escala", icon: CalendarCheck }] : []),
    { label: "Pesquisa", href: "/pesquisa", icon: MessageSquareHeart },
    // Plano C do dia de ação: folhas em branco para anotar se o sistema cair.
    { label: "Folhas de papel", href: "/folhas", icon: Printer },
    // Coordenador inclui os voluntários da própria área (admin também, em qualquer área).
    ...(user.areas.some((a) => a.role === "COORDENADOR") ? [{ label: "Minha equipe", href: "/equipe", icon: UserPlus }] : []),
    ...(user.canSeeReports ? [{ label: "Relatórios", href: "/relatorios", icon: ChartColumn }] : []),
  ];
  const admin = [
    { label: "Voluntários", href: "/voluntarios", icon: UserCog },
    { label: "Eventos", href: "/eventos", icon: CalendarDays },
    { label: "Auditoria", href: "/auditoria", icon: ShieldCheck },
  ];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader onClick={closeOnLink}>
        {/* Logo da igreja: inteira com o menu aberto, só o símbolo com ele recolhido. */}
        <Link href="/" className="block rounded-lg px-2 pt-2 pb-1 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:p-0">
          <Image
            src="/brand/semeando-familia-branca.png"
            alt="Igreja Semeando Família"
            width={634}
            height={226}
            priority
            className="h-auto w-full max-w-52 group-data-[collapsible=icon]:hidden"
          />
          <Image
            src="/brand/semeando-familia-simbolo-branca.png"
            alt="Igreja Semeando Família"
            width={222}
            height={222}
            className="hidden size-8 shrink-0 object-contain group-data-[collapsible=icon]:block"
          />
          <span className="mt-1 block text-xs font-medium tracking-wide text-sidebar-foreground/70 group-data-[collapsible=icon]:hidden">
            VIDA VIVA · AÇÃO SOCIAL
          </span>
        </Link>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip="Cadastro"
              className="bg-sun-600 font-medium text-white hover:bg-sun-700 hover:text-white active:bg-sun-700 active:text-white"
            >
              <Link href="/familias/nova">
                <UserPlus />
                <span>Cadastro</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      {/* Barra de rolagem fina e transparente; aparece de leve ao passar o mouse (ainda dá para ver que rola). */}
      <SidebarContent
        onClick={closeOnLink}
        className="[scrollbar-color:transparent_transparent] [scrollbar-width:thin] hover:[scrollbar-color:rgb(255_255_255/0.25)_transparent]"
      >
        <SidebarGroup>
          <SidebarGroupLabel>Geral</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {general.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton asChild isActive={isActive(item.href)} tooltip={item.label}>
                    <Link href={item.href}>
                      <item.icon />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {user.areas.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel>Minhas áreas</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {user.areas.map(({ area, role }) => {
                  const nav = AREA_NAV[area];
                  // Área nova no banco antes do código novo (deploy fora de ordem): pula em vez de quebrar o menu.
                  if (!nav) return null;
                  return (
                    <SidebarMenuItem key={area}>
                      <SidebarMenuButton asChild isActive={isActive(nav.href)} tooltip={AREA_LABELS[area]}>
                        <Link href={nav.href}>
                          <nav.icon style={{ color: AREA_COLORS[area] }} />
                          <span className="flex-1 truncate">{AREA_LABELS[area]}</span>
                          {role === "COORDENADOR" && (
                            <span className="rounded bg-sidebar-accent px-1.5 text-[10px] uppercase tracking-wide opacity-80">
                              coord.
                            </span>
                          )}
                        </Link>
                      </SidebarMenuButton>
                      {isActive(nav.href) && (
                        <SidebarMenuSub>
                          {nav.links.map((l) => (
                            <SidebarMenuSubItem key={l.path}>
                              <SidebarMenuSubButton asChild isActive={pathname === l.path}>
                                <Link href={l.path}>{l.label}</Link>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          ))}
                        </SidebarMenuSub>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {user.isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Administração</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {admin.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton asChild isActive={isActive(item.href)} tooltip={item.label}>
                      <Link href={item.href}>
                        <item.icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter onClick={closeOnLink}>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
                  <Avatar className="size-8 rounded-lg">
                    <AvatarFallback className="rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{user.name}</span>
                    <span className="truncate text-xs opacity-75">{user.isAdmin
                        ? "Administrador"
                        : user.areas.some((a) => a.role === "COORDENADOR")
                          ? "Coordenador"
                          : "Voluntário"}</span>
                  </span>
                  <ChevronsUpDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-56">
                <DropdownMenuLabel>{user.name}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/conta/senha">
                    <KeyRound />
                    Alterar minha senha
                  </Link>
                </DropdownMenuItem>
                <form action={logout}>
                  <DropdownMenuItem asChild>
                    <button type="submit" className="w-full">
                      <LogOut />
                      Sair
                    </button>
                  </DropdownMenuItem>
                </form>
                <form action={logoutEverywhere}>
                  <DropdownMenuItem asChild>
                    <button type="submit" className="w-full">
                      <MonitorSmartphone />
                      Sair de todos os aparelhos
                    </button>
                  </DropdownMenuItem>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
