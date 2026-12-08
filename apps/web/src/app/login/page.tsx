"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { Button, Card, ErrorNote, Input } from "@/components/ui";
import { useAuth } from "../providers";

export default function LoginPage() {
  const router = useRouter();
  const { signedIn, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && signedIn) router.replace("/");
  }, [loading, signedIn, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await db().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setError(/invalid/i.test(error.message) ? "Correo o contraseña incorrectos." : "No se pudo iniciar sesión. Revisa tu conexión.");
  }

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <Card className="w-full max-w-sm p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-brand-soft text-2xl" aria-hidden>
            🐾
          </div>
          <h1 className="text-xl font-bold">Hospital veterinario</h1>
          <p className="mt-1 text-sm text-muted">Backoffice · inicia sesión con tu cuenta</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <Input label="Correo" type="email" autoComplete="username" required value={email} onChange={setEmail} />
          <Input label="Contraseña" type="password" autoComplete="current-password" required value={password} onChange={setPassword} />
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? "Entrando…" : "Entrar"}
          </Button>
        </form>
      </Card>
    </main>
  );
}
