import { router, usePathname } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { db } from "@/lib/db";
import { Btn, Sheet, Txt, colors, fontSize, radius, spacing } from "./kit";

const NAV = [
  { href: "/", label: "Pizarrón", icon: "🩺" },
  { href: "/tareas", label: "Tareas", icon: "⏰" },
  { href: "/recepcion", label: "Recepción", icon: "🛎️" },
] as const;

/** Pantalla principal con barra lateral de navegación. */
export function Frame({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  const [confirmExit, setConfirmExit] = useState(false);
  return (
    <View style={{ flex: 1, flexDirection: "row" }}>
      <View accessibilityRole="tablist" style={{ width: 116, backgroundColor: colors.surface, borderRightWidth: 1, borderRightColor: colors.border, paddingVertical: spacing.lg, alignItems: "center", gap: spacing.sm }}>
        {NAV.map((n) => {
          const active = path === n.href;
          return (
            <Pressable
              key={n.href}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={n.label}
              onPress={() => router.replace(n.href)}
              style={{ width: 96, height: 84, borderRadius: radius.md, alignItems: "center", justifyContent: "center", gap: 4, backgroundColor: active ? colors.brandSoft : "transparent" }}
            >
              <Text style={{ fontSize: 28 }}>{n.icon}</Text>
              <Text style={{ fontSize: fontSize.sm, fontWeight: "700", color: active ? colors.brandDark : colors.text }}>{n.label}</Text>
            </Pressable>
          );
        })}
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar sesión de la tablet" onPress={() => setConfirmExit(true)} style={{ width: 96, height: 56, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: fontSize.sm, color: colors.textMuted }}>Salir</Text>
        </Pressable>
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.md, gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Txt size="xxl" bold>{title}</Txt>
            {subtitle ? <Txt muted>{subtitle}</Txt> : null}
          </View>
          {actions}
        </View>
        <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingTop: spacing.sm, gap: spacing.lg }}>{children}</ScrollView>
      </View>
      <Sheet open={confirmExit} onClose={() => setConfirmExit(false)} title="¿Cerrar la sesión de esta tablet?" width={460}>
        <Txt muted>Habrá que volver a escribir el correo y la contraseña de la tablet para usarla.</Txt>
        <View style={{ flexDirection: "row", gap: spacing.md, justifyContent: "flex-end" }}>
          <Btn label="Cancelar" variant="secondary" onPress={() => setConfirmExit(false)} />
          <Btn label="Cerrar sesión" variant="danger" onPress={() => db().auth.signOut()} />
        </View>
      </Sheet>
    </View>
  );
}

/** Pantalla de detalle con botón de regreso. */
export function Detail({ title, back = "/", actions, children }: { title: string; back?: "/" | "/recepcion" | "/tareas"; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Btn label="← Volver" variant="secondary" small onPress={() => (router.canGoBack() ? router.back() : router.replace(back))} />
        <Txt size="xl" bold style={{ flex: 1 }} numberOfLines={1}>{title}</Txt>
        {actions}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg }}>{children}</ScrollView>
    </View>
  );
}
