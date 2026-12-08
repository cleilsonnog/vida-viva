import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { OfflineBanner } from "@/components/offline-banner";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Vida Viva", template: "%s · Vida Viva" },
  description: "Gestão da Ação Social Vida Viva — Igreja Semeando Família",
  // iPhone: abre sem a barra do Safari e com o nome certo embaixo do ícone (o ícone é o app/apple-icon.png).
  appleWebApp: { capable: true, title: "Vida Viva", statusBarStyle: "default" },
  applicationName: "Vida Viva",
};

export const viewport: Viewport = {
  themeColor: "#047857",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <OfflineBanner />
        {children}
      </body>
    </html>
  );
}
