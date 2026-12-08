"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { clinicalDayOf } from "@mvz/core";
import { listFollowups, resolveFollowup, type Enums } from "@mvz/db";
import { db } from "@/lib/db";
import { fmtDayShort } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import { useAuth } from "@/app/providers";
import { Badge, Button, Card, Empty, ErrorNote, Loading, Modal, PageHeader, TextArea, cx } from "@/components/ui";

type Followup = Awaited<ReturnType<typeof listFollowups>>[number];
const STATUS_LABEL: Record<Enums<"followup_status">, string> = { pendiente: "Pendiente", hecho: "Hecho", sin_respuesta: "Sin respuesta", cancelado: "Cancelado" };

export default function FollowupsPage() {
  const today = clinicalDayOf(new Date());
  const [tab, setTab] = useState<"pendiente" | "todos">("pendiente");
  const list = useQuery({ queryKey: ["followups", tab], queryFn: () => listFollowups(db(), tab === "pendiente" ? { status: "pendiente" } : {}) });
  const [open, setOpen] = useState<Followup | null>(null);

  return (
    <>
      <PageHeader title="Seguimiento" subtitle="Llamadas y revisiones programadas al dar de alta." />
      <div className="mb-4 flex gap-2">
        {(["pendiente", "todos"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t} className={cx("rounded-full px-4 py-1.5 text-sm font-semibold", tab === t ? "bg-brand text-white" : "bg-surface-alt text-ink")}>
            {t === "pendiente" ? "Pendientes" : "Todos"}
          </button>
        ))}
      </div>
      {list.isPending ? <Loading /> : !list.data?.length ? <Empty title="Nada pendiente">Los seguimientos se crean al dar de alta con fecha de revisión o de llamada.</Empty> : (
        <ul className="space-y-3">
          {list.data.map((f) => {
            const overdue = f.status === "pendiente" && f.due_date < today;
            const due = f.status === "pendiente" && f.due_date === today;
            return (
              <li key={f.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-semibold">
                      {f.kind === "llamada" ? "📞 Llamar" : "🩺 Revisión"} ·{" "}
                      <Link href={`/pacientes/${f.patient.id}`} className="text-brand-dark hover:underline">
                        {f.patient.name}
                      </Link>
                    </p>
                    <p className="text-sm">
                      {f.patient.owner.full_name} · <a href={`tel:${f.patient.owner.phone}`} className="font-semibold">{f.patient.owner.phone}</a>
                    </p>
                    {f.reason ? <p className="text-sm text-muted">{f.reason}</p> : null}
                    {f.result_note ? <p className="mt-1 text-sm">Resultado: {f.result_note}</p> : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge tone={overdue ? "danger" : due ? "warning" : f.status === "hecho" ? "success" : "neutral"}>
                      {f.status === "pendiente" ? (overdue ? `Vencido · ${fmtDayShort(f.due_date)}` : due ? "Hoy" : fmtDayShort(f.due_date)) : STATUS_LABEL[f.status]}
                    </Badge>
                    {f.status === "pendiente" ? <Button size="sm" onClick={() => setOpen(f)}>Registrar resultado</Button> : null}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {open ? <ResolveModal f={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function ResolveModal({ f, onClose }: { f: Followup; onClose: () => void }) {
  const { me } = useAuth();
  const [note, setNote] = useState("");
  const save = useAction((status: Enums<"followup_status">) => resolveFollowup(db(), f.id, status, note, me?.id), { onDone: onClose });
  return (
    <Modal open onClose={onClose} title={`${f.kind === "llamada" ? "Llamada" : "Revisión"} · ${f.patient.name}`}>
      <TextArea label="¿Cómo sigue? ¿Qué se acordó?" rows={3} autoFocus value={note} onChange={setNote} />
      <div className="mt-4 space-y-3">
        <ErrorNote>{save.error}</ErrorNote>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" busy={save.busy} onClick={() => save.run("cancelado")}>
            Ya no aplica
          </Button>
          <Button variant="secondary" busy={save.busy} onClick={() => save.run("sin_respuesta")}>
            No contestó
          </Button>
          <Button busy={save.busy} disabled={!note.trim()} onClick={() => save.run("hecho")}>
            Hecho
          </Button>
        </div>
      </div>
    </Modal>
  );
}
