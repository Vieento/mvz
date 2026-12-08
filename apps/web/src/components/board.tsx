"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { TaskUrgency } from "@mvz/core";
import { fetchWhiteboard, type WhiteboardRow } from "@mvz/db";
import { db } from "@/lib/db";
import { doseText, fmtTime } from "@/lib/format";
import { useNow, useRealtime } from "@/lib/hooks";
import { Badge, Card, Empty, ErrorNote, Loading, cx, type Tone } from "./ui";

export const URGENCY: Record<TaskUrgency, { label: string; tone: Tone; border: string }> = {
  atrasada: { label: "Atrasado", tone: "danger", border: "border-l-danger" },
  ahora: { label: "Toca ahora", tone: "warning", border: "border-l-accent" },
  proxima: { label: "Próxima tarea", tone: "info", border: "border-l-info" },
  futura: { label: "Al corriente", tone: "success", border: "border-l-success" },
  hecha: { label: "Al corriente", tone: "success", border: "border-l-success" },
};

export function useWhiteboard() {
  const now = useNow();
  useRealtime(["administrations", "treatment_orders", "hospitalizations"]);
  // La clave incluye el minuto redondeado para recalcular atrasos aunque nada cambie en la base.
  const tick = Math.floor(now.getTime() / 60_000);
  return useQuery({ queryKey: ["whiteboard", tick], queryFn: () => fetchWhiteboard(db()), placeholderData: (prev) => prev });
}

export function Whiteboard() {
  const board = useWhiteboard();
  if (board.isPending) return <Loading />;
  if (board.isError) return <ErrorNote>No se pudo cargar el pizarrón. Revisa la conexión.</ErrorNote>;
  if (!board.data.length) return <Empty title="No hay pacientes hospitalizados">Cuando un MVZ hospitalice a un paciente desde su consulta, aparecerá aquí.</Empty>;
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {board.data.map((h) => (
        <PatientCard key={h.id} h={h} />
      ))}
    </div>
  );
}

function PatientCard({ h }: { h: WhiteboardRow }) {
  const u = URGENCY[h.urgency];
  const next = h.tasks.slice(0, 4);
  return (
    <Link href={`/hospital/${h.id}`} className="block rounded-2xl focus-visible:outline-offset-4">
      <Card className={cx("h-full border-l-8 p-5 transition hover:shadow-md", u.border)}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xl font-bold">{h.patient.name}</p>
            <p className="truncate text-sm text-muted">{[h.patient.species, h.patient.breed, h.weight_kg ? `${h.weight_kg} kg` : null].filter(Boolean).join(" · ")}</p>
          </div>
          <span className="shrink-0 rounded-lg bg-surface-alt px-2.5 py-1 text-sm font-bold">{h.cage?.name ?? "Sin jaula"}</span>
        </div>
        <p className="mt-2 text-sm font-medium">{h.dx_presuntivo || "Sin diagnóstico presuntivo"}</p>
        <p className="text-xs text-muted">{h.mvz.full_name}</p>
        {h.patient.allergies ? <p className="mt-1 text-xs font-semibold text-danger">⚠ Alergias: {h.patient.allergies}</p> : null}
        <div className="mt-3 border-t border-line pt-3">
          <Badge tone={u.tone}>{u.label}</Badge>
          <ul className="mt-2 space-y-1 text-sm">
            {next.map((t) => (
              <li key={t.id} className="flex items-baseline gap-2">
                <span className={cx("w-12 shrink-0 font-bold tabular-nums", t.urgency === "atrasada" && "text-danger")}>{fmtTime(t.scheduled_at)}</span>
                <span className="truncate">
                  {t.order.name} <span className="text-muted">{t.order.kind === "monitoreo" ? "" : doseText(t.order)}</span>
                </span>
              </li>
            ))}
            {h.tasks.length > next.length ? <li className="text-xs text-muted">+ {h.tasks.length - next.length} más</li> : null}
            {!h.tasks.length ? <li className="text-muted">Sin tareas en las próximas 4 h.</li> : null}
          </ul>
        </div>
      </Card>
    </Link>
  );
}
