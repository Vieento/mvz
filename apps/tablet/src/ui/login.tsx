import { useState } from "react";
import { View } from "react-native";
import { db } from "@/lib/db";
import { Btn, Card, ErrorNote, Field, Txt, spacing } from "./kit";

/** La tablet inicia sesión una sola vez con su cuenta compartida; después cada persona firma con su PIN. */
export function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const { error } = await db().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setError(/invalid/i.test(error.message) ? "Correo o contraseña incorrectos." : "No se pudo iniciar sesión. Revisa el WiFi.");
  }

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl }}>
      <Card style={{ width: 460, maxWidth: "100%", gap: spacing.lg, padding: spacing.xxl }}>
        <View style={{ alignItems: "center", gap: spacing.xs }}>
          <Txt size="display">🐾</Txt>
          <Txt size="xl" bold>Hospital veterinario</Txt>
          <Txt muted style={{ textAlign: "center" }}>Configura esta tablet con su cuenta. Solo se hace una vez.</Txt>
        </View>
        <Field label="Correo de la tablet" value={email} onChange={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="username" />
        <Field label="Contraseña" value={password} onChange={setPassword} secureTextEntry autoComplete="current-password" onSubmitEditing={submit} />
        <ErrorNote>{error}</ErrorNote>
        <Btn label="Entrar" onPress={submit} busy={busy} disabled={!email.trim() || !password} />
      </Card>
    </View>
  );
}
