import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import { colors } from "@mvz/ui-tokens";
import { Providers } from "./providers";
import "./globals.css";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "MVZ · Hospital veterinario",
  description: "Recepción, hospitalización y seguimiento de pacientes.",
};

const cssVars = Object.fromEntries(Object.entries(colors).map(([k, v]) => [`--mvz-${k}`, v])) as React.CSSProperties;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: las extensiones del navegador agregan atributos a <html> antes de que
    // React cargue; solo silencia diferencias en este elemento, no en sus hijos.
    <html lang="es-MX" className={`${figtree.variable} h-full antialiased`} style={cssVars} suppressHydrationWarning>
      <body className="min-h-full font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
