"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  DOSE_UNITS, FREQUENCIES, FREQUENCY_LABEL, GRID_SLOTS, HOUR_MS, MONITORING_PARAMS, ROUTES, SLOT_HOURS,
  addDays, checkRange, clinicalDayOf, generateSchedule, mgPerKg, mlKgDay, nextSlotStart, slotLabel, taskUrgency,
  type DoseUnit, type Frequency, type MonitoringParam, type TaskUrgency,
} from "@mvz/core";
import {
  createOrder, fetchDaySheet, listCages, listMedications, recordAdministration, recordUnscheduled, setSupply, stopOrder,
  undoAdministration, updateHospitalization, type DaySheet, type SheetAdministration, type SheetOrder, type Tables,
} from "@mvz/db";
import { db } from "@/lib/db";
import { age, sexText, doseText, fmtDateTime, fmtDay, fmtTime } from "@/lib/format";
import { useAction, useNow, useRealtime } from "@/lib/hooks";
import { useAuth } from "@/app/providers";
import { Badge, Button, Card, ErrorNote, Input, Loading, Modal, Select, TextArea, cx } from "./ui";

const KIND_LABEL = { medicamento: "Medicamento", fluido: "Fluidoterapia", procedimiento: "Procedimiento / cuidado", monitoreo: "Monitoreo" } as const;

const CELL: Record<TaskUrgency | "omitida" | "no_aplica", string> = {
  hecha: "bg-success-soft text-success",
  atrasada: "bg-danger-soft text-danger ring-1 ring-danger",
  ahora: "bg-accent-soft text-warning ring-1 ring-accent",
  proxima: "bg-info-soft text-info",
  futura: "bg-surface-alt text-muted",
  omitida: "bg-surface-alt text-danger",
  no_aplica: "bg-surface-alt text-muted",
};

function orderDetail(o: SheetOrder, weight: number | null) {
  if (o.kind === "monitoreo") return FREQUENCY_LABEL[o.frequency as Frequency] ?? o.frequency;
  const parts = [doseText(o)];
  const mgkg = mgPerKg({ dose: o.dose ?? 0, unit: (o.unit ?? "ml") as DoseUnit, concentrationMgMl: o.concentration_mg_ml, weightKg: weight });
  if (mgkg != null) parts.push(`${mgkg} mg/kg`);
  if (o.kind === "fluido" && o.unit === "ml/h" && o.dose && weight) parts.push(`${mlKgDay(o.dose, weight)} ml/kg/día`);
  return parts.filter(Boolean).join(" · ");
}

export function DaySheetView({ hospitalizationId }: { hospitalizationId: string }) {
  const { me } = useAuth();
  const now = useNow();
  const today = clinicalDayOf(now);
  const [day, setDay] = useState(today);
  useRealtime(["administrations", "treatment_orders", "hospitalizations", "supplies_used"]);

  const sheet = useQuery({ queryKey: ["sheet", hospitalizationId, day], queryFn: () => fetchDaySheet(db(), hospitalizationId, day) });
  const meds = useQuery({ queryKey: ["medications"], queryFn: () => listMedications(db()), staleTime: 300_000 });

  const [cell, setCell] = useState<{ order: SheetOrder; adm: SheetAdministration } | null>(null);
  const [extraFor, setExtraFor] = useState<SheetOrder | null>(null);
  const [stopping, setStopping] = useState<SheetOrder | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);

  if (sheet.isPending) return <Loading label="Cargando hoja…" />;
  if (sheet.isError) return <ErrorNote>No se pudo cargar la hoja. Revisa la conexión.</ErrorNote>;

  const s = sheet.data;
  const { hosp } = s;
  const active = !hosp.ended_at;
  const role = me?.role;
  const canOrder = active && role === "mvz";
  const canRecord = active && (role === "mvz" || role === "tecnico");
  const canEditHeader = active && (role === "mvz" || role === "tecnico" || role === "admin");
  const admittedDay = clinicalDayOf(new Date(hosp.admitted_at));
  const lastDay = hosp.ended_at ? clinicalDayOf(new Date(hosp.ended_at)) : addDays(today, 1);
  const currentSlot = day === today ? Math.floor((now.getTime() - s.start.getTime()) / (SLOT_HOURS * HOUR_MS)) : -1;

  const treatments = s.orders.filter((o) => o.kind !== "monitoreo");
  const monitoring = s.orders.filter((o) => o.kind === "monitoreo");

  const cellsOf = (o: SheetOrder, slot: number) =>
    s.administrations.filter((a) => a.order_id === o.id && Math.floor((new Date(a.scheduled_at).getTime() - s.start.getTime()) / (SLOT_HOURS * HOUR_MS)) === slot);

  const renderRow = (o: SheetOrder) => {
    const med = o.medication_id ? meds.data?.find((m) => m.id === o.medication_id) : meds.data?.find((m) => m.name === o.name);
    const mgkg = mgPerKg({ dose: o.dose ?? 0, unit: (o.unit ?? "ml") as DoseUnit, concentrationMgMl: o.concentration_mg_ml, weightKg: hosp.weight_kg });
    const range = checkRange(mgkg, med?.min_mg_kg, med?.max_mg_kg);
    const stopped = o.status !== "activa";
    return (
      <tr key={o.id} className={cx(stopped && "opacity-60")}>
        <th scope="row" className="sticky left-0 z-10 w-72 min-w-72 border-b border-r border-line bg-surface px-3 py-2 text-left align-top font-normal">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className={cx("font-semibold", stopped && "line-through")}>{o.name}</p>
              <p className="text-xs text-muted">{orderDetail(o, hosp.weight_kg)}</p>
              {o.notes ? <p className="text-xs italic text-muted">{o.notes}</p> : null}
              {range === "alta" || range === "baja" ? (
                <Badge tone="warning" className="mt-1">
                  Dosis {range} vs. rango del catálogo ({med?.min_mg_kg ?? "–"}–{med?.max_mg_kg ?? "–"} mg/kg)
                </Badge>
              ) : null}
              {stopped ? (
                <p className="text-xs text-danger">
                  {o.status === "suspendida" ? "Suspendida" : "Terminada"}
                  {o.stop_reason ? ` · ${o.stop_reason}` : ""}
                </p>
              ) : null}
            </div>
            {!stopped ? (
              <div className="no-print flex shrink-0 flex-col items-end gap-1">
                {canRecord ? (
                  <button onClick={() => setExtraFor(o)} className="text-xs font-semibold text-brand-dark hover:underline" title="Registrar fuera de horario">
                    + extra
                  </button>
                ) : null}
                {canOrder ? (
                  <button onClick={() => setStopping(o)} className="text-xs font-semibold text-danger hover:underline">
                    Suspender
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </th>
        {GRID_SLOTS.map((_, slot) => {
          const items = cellsOf(o, slot);
          return (
            <td key={slot} className={cx("border-b border-r border-line p-1 text-center align-middle", slot === currentSlot && "bg-brand-soft/40")}>
              <div className="flex flex-col items-center gap-1">
                {items.map((a) => (
                  <CellButton key={a.id} adm={a} order={o} now={now} onClick={() => setCell({ order: o, adm: a })} />
                ))}
              </div>
            </td>
          );
        })}
      </tr>
    );
  };

  const p = hosp.patient;
  return (
    <div>
      <Card className="mb-4 p-5 print:border-0 print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="print-only text-xs font-bold uppercase tracking-widest">Orden terapéutica</p>
            <h1 className="text-2xl font-bold">
              {p.name}{" "}
              <span className="text-base font-medium text-muted">
                {[p.species, p.breed, sexText(p), age(p.birth_date)].filter(Boolean).join(" · ")}
              </span>
            </h1>
            <p className="mt-1 text-sm text-muted">
              Tutor: {p.owner.full_name} · {p.owner.phone}
            </p>
            {p.allergies ? <p className="mt-1 text-sm font-semibold text-danger">⚠ Alergias: {p.allergies}</p> : null}
          </div>
          <div className="no-print flex items-center gap-2">
            {canEditHeader ? (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                Editar datos
              </Button>
            ) : null}
            <Link href={`/visitas/${hosp.visit_id}`} className="inline-flex h-10 items-center rounded-lg border border-line bg-surface px-4 text-sm font-semibold hover:bg-surface-alt">
              Visita y alta
            </Link>
            <Button variant="secondary" onClick={() => window.print()}>
              Imprimir hoja
            </Button>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-5">
          <Info label="Dx presuntivo" value={hosp.dx_presuntivo} />
          <Info label="Peso" value={hosp.weight_kg ? `${hosp.weight_kg} kg` : null} />
          <Info label="Jaula" value={hosp.cage?.name} />
          <Info label="MVZ responsable" value={hosp.mvz.full_name} />
          <Info label="Ingreso" value={fmtDateTime(hosp.admitted_at)} />
        </dl>
        {hosp.observations ? (
          <p className="mt-3 rounded-lg bg-accent-soft px-3 py-2 text-sm">
            <span className="font-semibold">Observaciones: </span>
            {hosp.observations}
          </p>
        ) : null}
        {!active ? <Badge tone="neutral" className="mt-3">Hospitalización terminada · {fmtDateTime(hosp.ended_at!)}</Badge> : null}
      </Card>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" className="no-print" disabled={day <= admittedDay} onClick={() => setDay(addDays(day, -1))} aria-label="Día anterior">
            ←
          </Button>
          <p className="min-w-56 text-center font-semibold first-letter:uppercase">
            {fmtDay(day)} {day === today ? <Badge tone="brand">Hoy</Badge> : null}
          </p>
          <Button variant="secondary" size="sm" className="no-print" disabled={day >= lastDay} onClick={() => setDay(addDays(day, 1))} aria-label="Día siguiente">
            →
          </Button>
          {day !== today && active ? (
            <Button variant="ghost" size="sm" className="no-print" onClick={() => setDay(today)}>
              Ir a hoy
            </Button>
          ) : null}
        </div>
        {canOrder ? (
          <Button className="no-print" onClick={() => setAdding(true)}>
            + Nueva indicación
          </Button>
        ) : null}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface print:rounded-none">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-surface-alt text-xs uppercase tracking-wide text-muted">
              <th className="sticky left-0 z-10 border-b border-r border-line bg-surface-alt px-3 py-2 text-left">Indicaciones</th>
              {GRID_SLOTS.map((h, i) => (
                <th key={h} className={cx("w-16 min-w-14 border-b border-r border-line px-1 py-2 text-center text-sm", i === currentSlot && "bg-brand text-white")}>
                  {slotLabel(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {treatments.length ? treatments.map(renderRow) : <EmptyRow text="Sin indicaciones para este día." />}
            <tr className="bg-surface-alt text-xs uppercase tracking-wide text-muted">
              <th colSpan={GRID_SLOTS.length + 1} className="border-b border-line px-3 py-1.5 text-left">
                Monitoreo
              </th>
            </tr>
            {monitoring.length ? monitoring.map(renderRow) : <EmptyRow text="Sin parámetros de monitoreo indicados." />}
          </tbody>
        </table>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Supplies sheet={s} canEdit={canRecord} staffId={me?.id ?? null} />
        <Card className="p-5">
          <h2 className="mb-2 font-bold">Simbología</h2>
          <ul className="grid grid-cols-2 gap-2 text-sm">
            <Legend cls={CELL.hecha} text="✓ Aplicada (iniciales)" />
            <Legend cls={CELL.ahora} text="Toca ahora" />
            <Legend cls={CELL.atrasada} text="Atrasada" />
            <Legend cls={CELL.proxima} text="Próxima" />
            <Legend cls={CELL.omitida} text="✕ Omitida (con motivo)" />
            <Legend cls={CELL.futura} text="Programada" />
          </ul>
          <div className="print-only mt-8 grid grid-cols-2 gap-8 text-sm">
            <p className="border-t border-ink pt-1">MVZ responsable</p>
            <p className="border-t border-ink pt-1">Elaboró</p>
          </div>
        </Card>
      </div>

      {cell ? <CellModal cell={cell} weight={hosp.weight_kg} canRecord={canRecord} meId={me?.id ?? null} isMvz={role === "mvz"} onClose={() => setCell(null)} /> : null}
      {extraFor ? <ExtraModal order={extraFor} onClose={() => setExtraFor(null)} /> : null}
      {stopping ? <StopModal order={stopping} onClose={() => setStopping(null)} /> : null}
      {adding ? <OrderModal sheet={s} meds={meds.data ?? []} onClose={() => setAdding(false)} /> : null}
      {editing ? <HeaderModal sheet={s} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}

function Info({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="font-semibold">{value || "—"}</dd>
    </div>
  );
}

function EmptyRow({ text }: { text: string }) {
  return (
    <tr>
      <td colSpan={GRID_SLOTS.length + 1} className="border-b border-line px-3 py-4 text-center text-sm text-muted">
        {text}
      </td>
    </tr>
  );
}

function Legend({ cls, text }: { cls: string; text: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className={cx("inline-block size-5 rounded-md", cls)} />
      {text}
    </li>
  );
}

function CellButton({ adm, order, now, onClick }: { adm: SheetAdministration; order: SheetOrder; now: Date; onClick: () => void }) {
  const at = new Date(adm.scheduled_at);
  const urgency = taskUrgency(adm.status, at, now);
  const style = adm.status === "omitida" ? CELL.omitida : adm.status === "no_aplica" ? CELL.no_aplica : CELL[urgency];
  const offSlot = at.getMinutes() !== 0 || adm.unscheduled;
  let text: string;
  if (adm.status === "aplicada") text = order.kind === "monitoreo" ? String(adm.value) : `✓ ${adm.by?.initials ?? ""}`;
  else if (adm.status === "omitida") text = "✕";
  else if (adm.status === "no_aplica") text = "N/A";
  else text = offSlot ? fmtTime(at) : "○";
  const label = `${order.name}, ${fmtTime(at)}: ${adm.status === "pendiente" ? (urgency === "atrasada" ? "atrasada" : "pendiente") : adm.status}`;
  return (
    <button onClick={onClick} aria-label={label} title={adm.note ?? label} className={cx("min-h-9 w-full min-w-12 rounded-md px-1 text-xs font-bold leading-tight", style)}>
      {text}
      {adm.status === "aplicada" && order.kind === "monitoreo" ? <span className="block text-[10px] font-medium opacity-80">{adm.by?.initials}</span> : null}
      {adm.unscheduled ? <span className="block text-[10px] font-medium opacity-80">extra {fmtTime(at)}</span> : null}
    </button>
  );
}

function CellModal({ cell, weight, canRecord, meId, isMvz, onClose }: { cell: { order: SheetOrder; adm: SheetAdministration }; weight: number | null; canRecord: boolean; meId: string | null; isMvz: boolean; onClose: () => void }) {
  const { order, adm } = cell;
  const isMon = order.kind === "monitoreo";
  const param = isMon ? MONITORING_PARAMS[order.param as MonitoringParam] : null;
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [skipping, setSkipping] = useState(false);
  const record = useAction(
    (status: "aplicada" | "omitida") => recordAdministration(db(), adm.id, { status, value: status === "aplicada" && isMon ? Number(value) : null, note }),
    { onDone: onClose },
  );
  const undo = useAction(() => undoAdministration(db(), adm.id), { onDone: onClose });
  const pending = adm.status === "pendiente";
  const valueOk = !isMon || (value.trim() !== "" && !Number.isNaN(Number(value)) && (!param || (Number(value) >= param.min && Number(value) <= param.max)));
  const canUndo = canRecord && !pending && (isMvz || adm.done_by === meId);

  return (
    <Modal open onClose={onClose} title={order.name}>
      <p className="text-sm text-muted">{orderDetail(order, weight)}</p>
      <p className="mt-1 text-sm">
        Programada: <span className="font-semibold">{fmtDateTime(adm.scheduled_at)}</span>
        {adm.unscheduled ? " (registro extra)" : ""}
      </p>

      {!pending ? (
        <div className="mt-4 rounded-lg bg-surface-alt p-3 text-sm">
          <p className="font-semibold">
            {adm.status === "aplicada" ? "Aplicada" : adm.status === "omitida" ? "Omitida" : "No aplica"}
            {adm.value != null ? ` · ${adm.value} ${param?.unit ?? ""}` : ""}
          </p>
          <p className="text-muted">
            {adm.by?.full_name ?? "—"} · {adm.done_at ? fmtDateTime(adm.done_at) : ""}
          </p>
          {adm.note ? <p className="mt-1">Nota: {adm.note}</p> : null}
        </div>
      ) : null}

      {pending && canRecord ? (
        <div className="mt-4 space-y-3">
          {isMon ? (
            <Input label={`${param?.label ?? order.name} (${param?.unit ?? ""})`} type="number" inputMode="decimal" step="any" autoFocus value={value} onChange={setValue}
              error={value && !valueOk ? `Valor fuera de lo posible (${param?.min}–${param?.max}).` : null} />
          ) : null}
          <TextArea label={skipping ? "Motivo (obligatorio)" : "Nota (opcional)"} rows={2} value={note} onChange={setNote} />
          <ErrorNote>{record.error}</ErrorNote>
          <div className="flex flex-wrap justify-end gap-2">
            {skipping ? (
              <>
                <Button variant="secondary" onClick={() => setSkipping(false)}>
                  Volver
                </Button>
                <Button variant="danger" busy={record.busy} disabled={!note.trim()} onClick={() => record.run("omitida")}>
                  Confirmar omisión
                </Button>
              </>
            ) : (
              <>
                <Button variant="secondary" onClick={() => setSkipping(true)}>
                  No se aplicó…
                </Button>
                <Button busy={record.busy} disabled={!valueOk} onClick={() => record.run("aplicada")}>
                  {isMon ? "Guardar valor" : "Marcar aplicada"}
                </Button>
              </>
            )}
          </div>
        </div>
      ) : null}

      {pending && !canRecord ? <p className="mt-4 text-sm text-muted">Tu rol solo puede consultar la hoja.</p> : null}

      {canUndo ? (
        <div className="mt-4 flex items-center justify-between gap-3">
          <ErrorNote>{undo.error}</ErrorNote>
          <Button variant="secondary" className="ml-auto" busy={undo.busy} onClick={() => undo.run(undefined)}>
            Deshacer registro
          </Button>
        </div>
      ) : null}
    </Modal>
  );
}

function ExtraModal({ order, onClose }: { order: SheetOrder; onClose: () => void }) {
  const isMon = order.kind === "monitoreo";
  const param = isMon ? MONITORING_PARAMS[order.param as MonitoringParam] : null;
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const save = useAction(() => recordUnscheduled(db(), order.id, { value: isMon ? Number(value) : null, note }), { onDone: onClose });
  return (
    <Modal open onClose={onClose} title={`Registro extra · ${order.name}`}>
      <p className="mb-3 text-sm text-muted">Se registra con la hora actual, fuera del horario programado{order.frequency === "PRN" ? " (PRN)" : ""}.</p>
      <div className="space-y-3">
        {isMon ? <Input label={`${param?.label} (${param?.unit})`} type="number" step="any" inputMode="decimal" autoFocus value={value} onChange={setValue} /> : null}
        <TextArea label="Nota" rows={2} value={note} onChange={setNote} />
        <ErrorNote>{save.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button busy={save.busy} disabled={isMon && (value.trim() === "" || Number.isNaN(Number(value)))} onClick={() => save.run(undefined)}>
            Registrar
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function StopModal({ order, onClose }: { order: SheetOrder; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const stop = useAction(() => stopOrder(db(), order.id, reason), { onDone: onClose });
  return (
    <Modal open onClose={onClose} title={`Suspender ${order.name}`}>
      <p className="mb-3 text-sm text-muted">Lo ya aplicado se conserva en la hoja. Se quitan las aplicaciones futuras.</p>
      <TextArea label="Motivo" rows={2} value={reason} onChange={setReason} autoFocus />
      <div className="mt-3 space-y-3">
        <ErrorNote>{stop.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" busy={stop.busy} onClick={() => stop.run(undefined)}>
            Suspender indicación
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function OrderModal({ sheet, meds, onClose }: { sheet: DaySheet; meds: Tables<"catalog_medications">[]; onClose: () => void }) {
  const weight = sheet.hosp.weight_kg;
  const [kind, setKind] = useState<keyof typeof KIND_LABEL>("medicamento");
  const [name, setName] = useState("");
  const [medId, setMedId] = useState<string | null>(null);
  const [dose, setDose] = useState("");
  const [unit, setUnit] = useState<string>("ml");
  const [conc, setConc] = useState("");
  const [route, setRoute] = useState<string>("IV");
  const [frequency, setFrequency] = useState<Frequency>("BID");
  const [param, setParam] = useState<MonitoringParam>("fc");
  const [notes, setNotes] = useState("");

  const starts = useMemo(() => {
    const now = new Date();
    const first = nextSlotStart(now);
    const list = [{ value: now.toISOString(), label: `Ahora (${fmtTime(now)})` }];
    for (let i = 0; i < 12; i++) {
      const d = new Date(first.getTime() + i * SLOT_HOURS * HOUR_MS);
      list.push({ value: d.toISOString(), label: fmtDateTime(d) });
    }
    return list;
  }, []);
  const [firstAt, setFirstAt] = useState(starts[1]!.value);

  const isMon = kind === "monitoreo";
  const isProc = kind === "procedimiento";
  const med = meds.find((m) => m.id === medId);
  const mgkg = mgPerKg({ dose: Number(dose), unit: unit as DoseUnit, concentrationMgMl: conc ? Number(conc) : null, weightKg: weight });
  const range = checkRange(mgkg, med?.min_mg_kg, med?.max_mg_kg);
  const preview = generateSchedule(frequency, new Date(firstAt), new Date(firstAt), new Date(new Date(firstAt).getTime() + 24 * HOUR_MS));

  function pickName(v: string) {
    setName(v);
    const m = meds.find((x) => x.name.toLowerCase() === v.trim().toLowerCase());
    setMedId(m?.id ?? null);
    if (m) {
      if (m.concentration_mg_ml) setConc(String(m.concentration_mg_ml));
      if (m.default_unit) setUnit(m.default_unit);
      if (m.default_route) setRoute(m.default_route);
      if (m.default_unit === "ml/h") setKind("fluido");
    }
  }

  const finalName = isMon ? MONITORING_PARAMS[param].label : name.trim();
  const valid = finalName.length > 0 && (isMon || isProc || Number(dose) > 0);
  const save = useAction(
    () =>
      createOrder(db(), sheet.hosp.id, {
        kind, name: finalName, frequency, first_at: firstAt,
        ...(isMon ? { param } : {}),
        ...(!isMon && !isProc ? { dose: Number(dose), unit: unit as DoseUnit, route: route as (typeof ROUTES)[number] } : {}),
        ...(conc && !isMon && !isProc ? { concentration_mg_ml: Number(conc) } : {}),
        ...(medId ? { medication_id: medId } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      }),
    { onDone: onClose },
  );

  return (
    <Modal open onClose={onClose} title="Nueva indicación" wide>
      <div className="grid gap-3 md:grid-cols-2">
        <Select label="Tipo" value={kind} onChange={(v) => setKind(v as keyof typeof KIND_LABEL)} options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))} />
        {isMon ? (
          <Select label="Parámetro" value={param} onChange={(v) => setParam(v as MonitoringParam)} options={Object.entries(MONITORING_PARAMS).map(([value, p]) => ({ value, label: `${p.label} (${p.unit})` }))} />
        ) : (
          <div>
            <Input label={isProc ? "Procedimiento o cuidado" : "Nombre"} list="mvz-meds" value={name} onChange={pickName} autoFocus placeholder={isProc ? "Ej. Cambio de vendaje" : "Escribe o elige del catálogo"} />
            <datalist id="mvz-meds">{meds.map((m) => <option key={m.id} value={m.name} />)}</datalist>
          </div>
        )}
        {!isMon && !isProc ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Dosis" type="number" step="any" min="0" inputMode="decimal" value={dose} onChange={setDose} />
              <Select label="Unidad" value={unit} onChange={setUnit} options={DOSE_UNITS} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Concentración (mg/ml)" type="number" step="any" min="0" inputMode="decimal" value={conc} onChange={setConc} hint="Del frasco. Opcional." />
              <Select label="Vía" value={route} onChange={setRoute} options={ROUTES} />
            </div>
          </>
        ) : null}
        <Select label="Frecuencia" value={frequency} onChange={(v) => setFrequency(v as Frequency)} options={FREQUENCIES.map((f) => ({ value: f, label: FREQUENCY_LABEL[f] }))} />
        <Select label="Primera aplicación" value={firstAt} onChange={setFirstAt} options={starts} />
        <TextArea label="Notas" rows={2} value={notes} onChange={setNotes} wrapClass="md:col-span-2" />
      </div>

      <div className="mt-4 rounded-lg bg-surface-alt p-3 text-sm">
        {!isMon && !isProc ? (
          <p>
            {mgkg != null ? (
              <>
                Equivale a <span className="font-bold">{mgkg} mg/kg</span> con peso de {weight} kg.
              </>
            ) : (
              <span className="text-muted">{weight ? "Captura dosis en ml y concentración (o dosis en mg) para ver mg/kg." : "Sin peso registrado: no se puede calcular mg/kg."}</span>
            )}
            {range === "alta" || range === "baja" ? <Badge tone="warning" className="ml-2">Dosis {range} vs. catálogo ({med?.min_mg_kg ?? "–"}–{med?.max_mg_kg ?? "–"} mg/kg)</Badge> : null}
          </p>
        ) : null}
        <p className="mt-1">
          Horario en las próximas 24 h:{" "}
          <span className="font-semibold">{frequency === "PRN" ? "sin horario (se registra cuando se aplica)" : preview.map(fmtTime).join(" · ")}</span>
        </p>
      </div>

      <div className="mt-4 space-y-3">
        <ErrorNote>{save.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button busy={save.busy} disabled={!valid} onClick={() => save.run(undefined)}>
            Agregar a la orden
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function HeaderModal({ sheet, onClose }: { sheet: DaySheet; onClose: () => void }) {
  const { hosp } = sheet;
  const cages = useQuery({ queryKey: ["cages"], queryFn: () => listCages(db()) });
  const [weight, setWeight] = useState(hosp.weight_kg ? String(hosp.weight_kg) : "");
  const [dx, setDx] = useState(hosp.dx_presuntivo ?? "");
  const [obs, setObs] = useState(hosp.observations ?? "");
  const [cage, setCage] = useState(hosp.cage?.id ?? "");
  const save = useAction(
    () => updateHospitalization(db(), hosp.id, { weight_kg: weight ? Number(weight) : null, dx_presuntivo: dx, observations: obs, cage_id: cage || null }),
    { onDone: onClose },
  );
  const free = (cages.data ?? []).filter((c) => c.id === hosp.cage?.id || !c.hospitalizations.some((h) => !h.ended_at));
  return (
    <Modal open onClose={onClose} title="Datos de la hospitalización">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Peso (kg)" type="number" step="any" min="0" inputMode="decimal" value={weight} onChange={setWeight} />
          <Select label="Jaula" value={cage} onChange={setCage} placeholder="Sin jaula" options={free.map((c) => ({ value: c.id, label: c.area ? `${c.name} · ${c.area}` : c.name }))} />
        </div>
        <Input label="Dx presuntivo" value={dx} onChange={setDx} />
        <TextArea label="Observaciones" value={obs} onChange={setObs} />
        <ErrorNote>{save.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button busy={save.busy} onClick={() => save.run(undefined)}>
            Guardar
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function Supplies({ sheet, canEdit, staffId }: { sheet: DaySheet; canEdit: boolean; staffId: string | null }) {
  const set = useAction(({ id, qty }: { id: string; qty: number }) => setSupply(db(), sheet.hosp.id, sheet.day, id, qty, staffId));
  return (
    <Card className="p-5">
      <h2 className="mb-2 font-bold">Material del día</h2>
      <ul className="divide-y divide-line">
        {sheet.catalog.map((c) => {
          const qty = sheet.supplies.find((x) => x.supply_id === c.id)?.quantity ?? 0;
          return (
            <li key={c.id} className="flex items-center justify-between py-1.5 text-sm">
              <span>{c.name}</span>
              <span className="flex items-center gap-2">
                {canEdit ? (
                  <Button variant="secondary" size="sm" className="no-print w-8 px-0" disabled={qty === 0 || set.busy} aria-label={`Quitar ${c.name}`} onClick={() => set.run({ id: c.id, qty: qty - 1 })}>
                    −
                  </Button>
                ) : null}
                <span className="w-8 text-center text-base font-bold tabular-nums">{qty}</span>
                {canEdit ? (
                  <Button variant="secondary" size="sm" className="no-print w-8 px-0" disabled={set.busy} aria-label={`Agregar ${c.name}`} onClick={() => set.run({ id: c.id, qty: qty + 1 })}>
                    +
                  </Button>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
      <ErrorNote>{set.error}</ErrorNote>
    </Card>
  );
}
