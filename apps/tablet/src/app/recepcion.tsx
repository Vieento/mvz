import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { VISIT_STATUS_LABEL, waitExceeded, waited } from "@mvz/core";
import { fetchQueue } from "@mvz/db";
import { db } from "@/lib/db";
import { useNow, useRealtime } from "@/lib/hooks";
import { Frame } from "@/ui/frame";
import { Badge, Btn, Empty, ErrorNote, Loading, Txt, colors, radius, spacing } from "@/ui/kit";
import { TriageBadge } from "@/ui/triage";

export default function ReceptionScreen() {
  const now = useNow();
  useRealtime(["visits"]);
  const queue = useQuery({ queryKey: ["queue"], queryFn: () => fetchQueue(db()) });
  return (
    <Frame title="Recepción" subtitle="Sala de espera por urgencia y hora de llegada." actions={<Btn label="+ Registrar llegada" onPress={() => router.push("/llegada")} />}>
      {queue.isPending ? <Loading /> : queue.isError ? <ErrorNote>No se pudo cargar la sala de espera. Revisa el WiFi.</ErrorNote> : !queue.data.length ? (
        <Empty title="Sala de espera vacía">Registra la llegada de un paciente para empezar.</Empty>
      ) : (
        queue.data.map((v) => {
          const late = v.status !== "consulta" && waitExceeded({ level: v.triage_level, arrivedAt: new Date(v.arrived_at) }, now);
          return (
            <Pressable
              key={v.id}
              accessibilityRole="button"
              accessibilityLabel={`${v.patient.name}, ${v.reason}`}
              onPress={() => router.push({ pathname: "/visita/[id]", params: { id: v.id } })}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.lg, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, opacity: pressed ? 0.85 : 1 })}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Txt size="xl" bold numberOfLines={1}>{v.patient.name} <Txt muted>· {[v.patient.species, v.patient.breed].filter(Boolean).join(", ")}</Txt></Txt>
                <Txt size="lg" numberOfLines={1}>{v.reason}</Txt>
                <Txt muted>{v.patient.owner.full_name} · {v.patient.owner.phone}</Txt>
              </View>
              <View style={{ alignItems: "flex-end", gap: 6 }}>
                <TriageBadge level={v.triage_level} />
                <Badge label={`${VISIT_STATUS_LABEL[v.status]}${v.status === "consulta" && v.mvz ? ` · ${v.mvz.initials}` : ""}`} bg={v.status === "consulta" ? colors.brandSoft : undefined} fg={v.status === "consulta" ? colors.brandDark : undefined} />
                <Txt size="sm" bold={late} color={late ? colors.danger : colors.textMuted}>Espera: {waited(v.arrived_at, now)}{late ? " · excede lo recomendado" : ""}</Txt>
              </View>
            </Pressable>
          );
        })
      )}
    </Frame>
  );
}
