import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { doseText, fmtTime } from "@mvz/core";
import { urgencyColors } from "@mvz/ui-tokens";
import type { WhiteboardRow, WhiteboardTask } from "@mvz/db";
import { URGENCY_LABEL, useWhiteboard } from "@/lib/board";
import { Frame } from "@/ui/frame";
import { Badge, Btn, Empty, ErrorNote, Loading, Txt, colors, radius, spacing } from "@/ui/kit";
import { RecordSheet } from "@/ui/record";

type Item = { task: WhiteboardTask; hosp: WhiteboardRow };

/** Todo lo que toca ahora, y lo atrasado, de todos los pacientes en una sola lista. */
export default function TasksScreen() {
  const board = useWhiteboard();
  const [open, setOpen] = useState<Item | null>(null);

  const items: Item[] = (board.data ?? [])
    .flatMap((hosp) => hosp.tasks.map((task) => ({ task, hosp })))
    .sort((a, b) => a.task.scheduled_at.localeCompare(b.task.scheduled_at));
  const due = items.filter((i) => i.task.urgency === "atrasada" || i.task.urgency === "ahora");
  const soon = items.filter((i) => i.task.urgency === "proxima" || i.task.urgency === "futura");

  const renderItem = ({ task, hosp }: Item) => {
    const u = urgencyColors[task.urgency];
    return (
      <Pressable
        key={task.id}
        accessibilityRole="button"
        accessibilityLabel={`${fmtTime(task.scheduled_at)}, ${hosp.patient.name}, ${task.order.name}, ${URGENCY_LABEL[task.urgency]}`}
        onPress={() => setOpen({ task, hosp })}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.lg, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, minHeight: 80, opacity: pressed ? 0.85 : 1 })}
      >
        <Txt size="xxl" bold color={task.urgency === "atrasada" ? colors.danger : colors.text} style={{ width: 92 }}>{fmtTime(task.scheduled_at)}</Txt>
        <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 6, minWidth: 56, alignItems: "center" }}>
          <Txt bold>{hosp.cage?.name ?? "—"}</Txt>
        </View>
        <View style={{ flex: 1 }}>
          <Txt size="lg" bold numberOfLines={1}>{hosp.patient.name} · {task.order.name}</Txt>
          <Txt muted numberOfLines={1}>{task.order.kind === "monitoreo" ? "Medir y capturar" : doseText(task.order)}</Txt>
        </View>
        <Badge label={URGENCY_LABEL[task.urgency]} bg={u.bg} fg={u.fg} />
      </Pressable>
    );
  };

  return (
    <Frame title="Tareas" subtitle="Lo que toca ahora en todo el hospital. Toca una tarea para registrarla.">
      {board.isPending ? <Loading /> : board.isError ? <ErrorNote>No se pudieron cargar las tareas. Revisa el WiFi.</ErrorNote> : !items.length ? (
        <Empty title="Todo al corriente">No hay tareas pendientes en las próximas 4 horas.</Empty>
      ) : (
        <>
          <Txt size="lg" bold>Ahora y atrasadas ({due.length})</Txt>
          {due.length ? due.map(renderItem) : <Txt muted>Nada pendiente en este momento.</Txt>}
          <Txt size="lg" bold style={{ marginTop: spacing.md }}>Próximas 4 horas ({soon.length})</Txt>
          {soon.length ? soon.map(renderItem) : <Txt muted>Sin tareas próximas.</Txt>}
        </>
      )}
      {open ? (
        <>
          <RecordSheet patient={open.hosp.patient.name} order={open.task.order} adm={open.task} weight={open.hosp.weight_kg} canRecord onClose={() => setOpen(null)} />
        </>
      ) : null}
      {board.data?.length ? <Btn label="Ver pizarrón" variant="ghost" onPress={() => router.replace("/")} /> : null}
    </Frame>
  );
}
