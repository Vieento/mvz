"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect } from "react";
import { ROLE_LABEL, type Role } from "@mvz/core";
import { db } from "@/lib/db";
import { useAuth } from "@/app/providers";
import { Button, Card, Loading, cx } from "./ui";

const NAV: { href: string; label: string; icon: string; roles?: Role[] }[] = [
  { href: "/", label: "Tablero", icon: "🏠" },
  { href: "/recepcion", label: "Recepción", icon: "🛎️" },
  { href: "/hospital", label: "Hospitalización", icon: "🩺" },
  { href: "/pacientes", label: "Expedientes", icon: "📁" },
  { href: "/seguimiento", label: "Seguimiento", icon: "📞" },
  { href: "/reportes", label: "Reportes", icon: "📊" },
  { href: "/catalogos", label: "Catálogos", icon: "🗂️", roles: ["admin", "mvz"] },
  { href: "/personal", label: "Personal", icon: "👥", roles: ["admin"] },
  { href: "/auditoria", label: "Auditoría", icon: "🔎", roles: ["admin"] },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const { loading, signedIn, me } = useAuth();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (!loading && !signedIn) router.replace("/login");
  }, [loading, signedIn, router]);

  if (loading || !signedIn) return <Loading />;

  const signOut = () => db().auth.signOut();

  if (!me || me.role === "dispositivo") {
    return (
      <main className="grid min-h-screen place-items-center px-4">
        <Card className="max-w-md p-8 text-center">
          <h1 className="text-lg font-bold">{me ? "Esta cuenta es de la tablet" : "Tu cuenta no está dada de alta"}</h1>
          <p className="mt-2 text-sm text-muted">
            {me
              ? "La cuenta compartida de la tablet no entra al backoffice. Usa tu cuenta personal."
              : "Pide a administración que te agregue al personal de la clínica para poder entrar."}
          </p>
          <Button variant="secondary" className="mt-5" onClick={signOut}>
            Cerrar sesión
          </Button>
        </Card>
      </main>
    );
  }

  const role = me.role as Role;
  return (
    <div className="flex min-h-screen">
      <aside className="no-print sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-line bg-surface p-4">
        <div className="mb-6 flex items-center gap-2 px-2">
          <span className="grid size-9 place-items-center rounded-xl bg-brand-soft text-lg" aria-hidden>
            🐾
          </span>
          <span className="font-bold leading-tight">
            Hospital
            <br />
            veterinario
          </span>
        </div>
        <nav className="flex-1 space-y-1">
          {NAV.filter((n) => !n.roles || n.roles.includes(role)).map((n) => {
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cx("flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium", active ? "bg-brand-soft text-brand-dark" : "text-ink hover:bg-surface-alt")}
              >
                <span aria-hidden>{n.icon}</span>
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line pt-3">
          <p className="truncate px-2 text-sm font-semibold">{me.full_name}</p>
          <p className="px-2 text-xs text-muted">{ROLE_LABEL[role]}</p>
          <button onClick={signOut} className="mt-2 w-full rounded-lg px-2 py-1.5 text-left text-sm text-muted hover:bg-surface-alt">
            Cerrar sesión
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-8 py-7 print:p-0">
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </main>
    </div>
  );
}
