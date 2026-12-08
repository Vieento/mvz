import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { doseText, fmtTime } from "@mvz/core";
import { urgencyColors } from "@mvz/ui-tokens";
import type { WhiteboardRow } from "@mvz/db";
import { STRIPE, URGENCY_LABEL, useWhiteboard } from "@/lib/board";
import { Frame } from "@/ui/frame";
import { Badge, Empty, ErrorNote, Loading, Txt, colors, radius, spacing } from "@/ui/kit";

export default function WhiteboardScreen() {
  const board = useWhiteboard();
  const late = board.data?.reduce((n, h) => n + h.tasks.filter((t) => t.urgency === "atrasada").length, 0) ?? 0;
  return (
    <Frame title="Hospitalizados" subtitle={board.data ? `${board.data.length} ${board.data.length === 1 ? "paciente" : "pacientes"}${late ? ` · ${late} ${late === 1 ? "tarea atrasada" : "tareas atrasadas"}` : ""}` : undefined}>
      {board.isPending ? <Loading /> : board.isError ? <ErrorNote>No se pudo cargar el pizarrón. Revisa el WiFi.</ErrorNote> : !board.data.length ? (
        <Empty title="No hay pacientes hospitalizados">Cuando un MVZ hospitalice a un paciente desde su consulta, aparecerá aquí.</Empty>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.lg }}>
          {board.data.map((h) => <PatientCard key={h.id} h={h} />)}
        </View>
      )}
    </Frame>
  );
}

function PatientCard({ h }: { h: WhiteboardRow }) {
  const u = urgencyColors[h.urgency === "futura" ? "hecha" : h.urgency];
  const next = h.tasks.slice(0, 3);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${h.patient.name}, ${h.cage?.name ?? "sin jaula"}, ${URGENCY_LABEL[h.urgency]}`}
      onPress={() => router.push({ pathname: "/hoja/[id]", params: { id: h.id } })}
      style={({ pressed }) => ({ width: 360, flexGrow: 1, maxWidth: 520, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 10, borderLeftColor: STRIPE[h.urgency], padding: spacing.lg, gap: spacing.sm, opacity: pressed ? 0.85 : 1 })}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Txt size="xxl" bold numberOfLines={1}>{h.patient.name}</Txt>
          <Txt muted numberOfLines={1}>{[h.patient.species, h.patient.breed, h.weight_kg ? `${h.weight_kg} kg` : null].filter(Boolean).join(" · ")}</Txt>
        </View>
        <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 8 }}>
          <Txt size="xl" bold>{h.cage?.name ?? "—"}</Txt>
        </View>
      </View>
      <Txt bold numberOfLines={1}>{h.dx_presuntivo || "Sin diagnóstico presuntivo"}</Txt>
      {h.patient.allergies ? <Txt bold color={colors.danger}>⚠ Alergias: {h.patient.allergies}</Txt> : null}
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm, gap: 6 }}>
        <Badge label={URGENCY_LABEL[h.urgency]} bg={u.bg} fg={u.fg} />
        {next.map((t) => (
          <View key={t.id} style={{ flexDirection: "row", gap: spacing.sm }}>
            <Txt bold color={t.urgency === "atrasada" ? colors.danger : colors.text} style={{ width: 58 }}>{fmtTime(t.scheduled_at)}</Txt>
            <Txt numberOfLines={1} style={{ flex: 1 }}>{t.order.name} <Txt muted>{t.order.kind === "monitoreo" ? "" : doseText(t.order)}</Txt></Txt>
          </View>
        ))}
        {h.tasks.length > next.length ? <Txt size="sm" muted>+ {h.tasks.length - next.length} más</Txt> : null}
        {!h.tasks.length ? <Txt muted>Sin tareas en las próximas 4 h.</Txt> : null}
      </View>
    </Pressable>
  );
}
