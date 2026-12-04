import type { MetadataRoute } from "next";

// Instalar na tela de início (Android e iPhone). Sem manifest, o Android usava o título da página
// aberta como nome do app ("Novo voluntário"). Sem service worker: o sistema precisa de internet.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Vida Viva — Semeando Família",
    short_name: "Vida Viva",
    description: "Gestão da Ação Social Vida Viva — Igreja Semeando Família",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#047857",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
