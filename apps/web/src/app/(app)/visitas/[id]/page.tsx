"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { TRIAGE_INFO, TRIAGE_LEVELS, VISIT_STATUS_LABEL, triageSchema, type TriageLevel } from "@mvz/core";
import { triageColors } from "@mvz/ui-tokens";
import {
  admitPatient, cancelVisit, dischargePatient, fetchVisit, listCages, saveSoap, saveTriage, startConsult, type Enums,
} from "@mvz/db";
import { db } from "@/lib/db";
import { age, fmtDateTime, fmtDayShort } from "@/lib/format";
import { useAction, useRealtime } from "@/lib/hooks";
import { useAuth } from "@/app/providers";
import { TriageBadge } from "@/components/queue";
import { Badge, Button, Card, ErrorNote, Input, Loading, Modal, Select, TextArea, cx } from "@/components/ui";

type Visit = Awaited<ReturnType<typeof fetchVisit>>;

const OUTCOMES: { value: Enums<"discharge_outcome">; label: string }[] = [
  { value: "alta", label: "Alta médica" },
  { value: "alta_voluntaria", label: "Alta voluntaria" },
  { value: "referido", label: "Referido a otro centro" },
  { value: "fallecido", label: "Fallecido" },
  { value: "eutanasia", label: "Eutanasia" },
];

export default function VisitPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { me } = useAuth();
  useRealtime(["visits"]);
  const visit = useQuery({ queryKey: ["visit", id], queryFn: () => fetchVisit(db(), id) });
  const [modal, setModal] = useState<"triage" | "soap" | "admit" | "discharge" | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const start = useAction(() => startConsult(db(), id, me?.role === "mvz" ? me.id : null));
  const cancel = useAction(() => cancelVisit(db(), id), { onDone: () => router.push("/recepcion") });

  if (visit.isPending) return <Loading />;
  if (visit.isError) return <ErrorNote>No se encontró la visita.</ErrorNote>;

  const v = visit.data;
  const p = v.patient;
  const open = !["alta", "cancelada"].includes(v.status);
  const isMvz = me?.role === "mvz";
  const triage = [...v.triage].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const notes = [...v.soap_notes].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const hosp = v.hospitalizations;
  const discharge = v.discharges;

  return (
    <div className="max-w-5xl">
      <Link href="/recepcion" className="no-print mb-3 inline-block text-sm font-semibold text-brand-dark hover:underline">
        ← Recepción
      </Link>

      <Card className="mb-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">
              <Link href={`/pacientes/${p.id}`} className="hover:underline">
                {p.name}
              </Link>{" "}
              <span className="text-base font-medium text-muted">{[p.species, p.breed, p.sex, age(p.birth_date)].filter(Boolean).join(" · ")}</span>
            </h1>
            <p className="mt-1 text-sm text-muted">
              Tutor: {p.owner.full_name} · {p.owner.phone}
            </p>
            {p.allergies ? <p className="mt-1 text-sm font-semibold text-danger">⚠ Alergias: {p.allergies}</p> : null}
            <p className="mt-3 text-sm">
              <span className="font-semibold">Motivo: </span>
              {v.reason}
            </p>
            <p className="text-xs text-muted">Llegó {fmtDateTime(v.arrived_at)}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Badge tone={v.status === "alta" ? "success" : v.status === "cancelada" ? "neutral" : "brand"}>{VISIT_STATUS_LABEL[v.status]}</Badge>
            <TriageBadge level={v.triage_level} />
            {v.mvz ? <span className="text-xs text-muted">Atiende: {v.mvz.full_name}</span> : null}
          </div>
        </div>

        {open ? (
          <div className="no-print mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
            <Button variant="secondary" onClick={() => setModal("triage")}>
              {triage.length ? "Repetir triage" : "Hacer triage"}
            </Button>
            {["recepcion", "triage"].includes(v.status) ? (
              <Button variant="secondary" busy={start.busy} onClick={() => start.run(undefined)}>
                Pasar a consulta
              </Button>
            ) : null}
            {isMvz ? (
              <>
                <Button variant="secondary" onClick={() => setModal("soap")}>
                  + Nota de consulta
                </Button>
                {v.status !== "hospitalizado" ? <Button onClick={() => setModal("admit")}>Hospitalizar</Button> : null}
                <Button variant={v.status === "hospitalizado" ? "primary" : "secondary"} onClick={() => setModal("discharge")}>
                  Dar de alta
                </Button>
              </>
            ) : (
              <span className="self-center text-xs text-muted">La nota de consulta, hospitalizar y el alta requieren cuenta de MVZ.</span>
            )}
            {hosp ? (
              <Link href={`/hospital/${hosp.id}`} className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-semibold text-brand-dark hover:bg-brand-soft">
                Ver orden terapéutica →
              </Link>
            ) : null}
            {["recepcion", "triage"].includes(v.status) ? (
              <Button variant="ghost" className="ml-auto text-danger" busy={cancel.busy} onClick={() => (confirmCancel ? cancel.run(undefined) : setConfirmCancel(true))}>
                {confirmCancel ? "Confirmar: se retira sin atención" : "Cancelar visita"}
              </Button>
            ) : null}
          </div>
        ) : hosp ? (
          <Link href={`/hospital/${hosp.id}`} className="no-print mt-4 inline-block text-sm font-semibold text-brand-dark hover:underline">
            Ver orden terapéutica de esta estancia →
          </Link>
        ) : null}
        <ErrorNote>{start.error ?? cancel.error}</ErrorNote>
      </Card>

      {discharge ? (
        <Card className="mb-4 border-success p-5">
          <div className="flex items-start justify-between">
            <h2 className="font-bold">Alta · {OUTCOMES.find((o) => o.value === discharge.outcome)?.label}</h2>
            <Button variant="secondary" size="sm" className="no-print" onClick={() => window.print()}>
              Imprimir indicaciones
            </Button>
          </div>
          <p className="text-xs text-muted">{fmtDateTime(discharge.created_at)}</p>
          <Block label="Resumen" text={discharge.summary} />
          <Block label="Indicaciones para casa" text={discharge.home_instructions} />
          <Block label="Medicamentos" text={discharge.medications} />
          {discharge.recheck_date ? <p className="mt-3 text-sm font-semibold">Revisión: {fmtDayShort(discharge.recheck_date)}</p> : null}
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 font-bold">Triage</h2>
          {triage.length ? (
            triage.map((t, i) => (
              <div key={t.id} className={cx("text-sm", i > 0 && "mt-3 border-t border-line pt-3 opacity-70")}>
                <div className="mb-2 flex items-center justify-between">
                  <TriageBadge level={t.level} />
                  <span className="text-xs text-muted">{fmtDateTime(t.created_at)}</span>
                </div>
                <dl className="grid grid-cols-3 gap-2">
                  <Vital label="Peso" value={t.weight_kg} unit="kg" />
                  <Vital label="FC" value={t.fc} unit="lpm" />
                  <Vital label="FR" value={t.fr} unit="rpm" />
                  <Vital label="T°" value={t.temp} unit="°C" />
                  <Vital label="TLLC" value={t.tllc} unit="s" />
                  <Vital label="Dolor" value={t.dolor} unit="/10" />
                </dl>
                {t.mucosas ? <p className="mt-2">Mucosas: {t.mucosas}</p> : null}
                {t.notes ? <p className="mt-1 text-muted">{t.notes}</p> : null}
              </div>
            ))
          ) : (
            <p className="text-sm text-muted">Aún sin triage.</p>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 font-bold">Notas de consulta (SOAP)</h2>
          {notes.length ? (
            notes.map((n, i) => (
              <div key={n.id} className={cx("text-sm", i > 0 && "mt-4 border-t border-line pt-4")}>
                <p className="text-xs text-muted">
                  {n.author.full_name} · {fmtDateTime(n.created_at)}
                </p>
                {n.dx_presuntivo ? <p className="mt-1 font-semibold">Dx presuntivo: {n.dx_presuntivo}</p> : null}
                {n.dx_definitivo ? <p className="font-semibold">Dx definitivo: {n.dx_definitivo}</p> : null}
                <Block label="S · Subjetivo" text={n.subjective} />
                <Block label="O · Objetivo" text={n.objective} />
                <Block label="A · Análisis" text={n.assessment} />
                <Block label="P · Plan" text={n.plan} />
              </div>
            ))
          ) : (
            <p className="text-sm text-muted">Aún sin notas.</p>
          )}
        </Card>
      </div>

      {v.consents.length ? (
        <Card className="mt-4 p-5">
          <h2 className="mb-2 font-bold">Consentimientos firmados</h2>
          <ul className="text-sm">
            {v.consents.map((c) => (
              <li key={c.id}>
                {c.title} · firmó {c.signer_name} · {fmtDateTime(c.signed_at)}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {modal === "triage" ? <TriageModal visitId={id} staffId={me?.id ?? null} lastWeight={triage[0]?.weight_kg ?? null} onClose={() => setModal(null)} /> : null}
      {modal === "soap" ? <SoapModal visitId={id} last={notes[0]} onClose={() => setModal(null)} /> : null}
      {modal === "admit" ? <AdmitModal visit={v} onClose={() => setModal(null)} onDone={(hid) => {
        setModal(null);
        router.push(`/hospital/${hid}`);
      }} /> : null}
      {modal === "discharge" ? <DischargeModal visitId={id} hospitalized={v.status === "hospitalizado"} onClose={() => setModal(null)} /> : null}
    </div>
  );
}

function Vital({ label, value, unit }: { label: string; value: number | null; unit: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="font-semibold">{value != null ? `${value} ${unit}` : "—"}</dd>
    </div>
  );
}

function Block({ label, text }: { label: string; text: string | null }) {
  if (!text) return null;
  return (
    <div className="mt-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="whitespace-pre-wrap text-sm">{text}</p>
    </div>
  );
}

function TriageModal({ visitId, staffId, lastWeight, onClose }: { visitId: string; staffId: string | null; lastWeight: number | null; onClose: () => void }) {
  const [level, setLevel] = useState<TriageLevel | null>(null);
  const [f, setF] = useState({ weight_kg: lastWeight ? String(lastWeight) : "", fc: "", fr: "", temp: "", tllc: "", dolor: "", mucosas: "", notes: "" });
  const [invalid, setInvalid] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const save = useAction((input: ReturnType<typeof triageSchema.parse>) => saveTriage(db(), visitId, input, staffId), { onDone: onClose });

  function submit() {
    const clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ""));
    const parsed = triageSchema.safeParse({ ...clean, level });
    if (!parsed.success) return setInvalid("Revisa los valores: alguno está fuera de lo posible.");
    setInvalid(null);
    save.run(parsed.data);
  }

  return (
    <Modal open onClose={onClose} title="Triage" wide>
      <p className="mb-2 text-sm font-medium">Nivel de urgencia</p>
      <div className="grid gap-2 md:grid-cols-2">
        {TRIAGE_LEVELS.map((l) => (
          <button
            key={l}
            onClick={() => setLevel(l)}
            aria-pressed={level === l}
            className={cx("rounded-xl border-2 p-3 text-left transition", level === l ? "border-ink" : "border-transparent opacity-80 hover:opacity-100")}
            style={{ background: triageColors[l].bg, color: triageColors[l].fg }}
          >
            <span className="block font-bold">{TRIAGE_INFO[l].label}</span>
            <span className="block text-xs">{TRIAGE_INFO[l].description}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Input label="Peso (kg)" type="number" step="any" inputMode="decimal" value={f.weight_kg} onChange={set("weight_kg")} />
        <Input label="FC (lpm)" type="number" inputMode="numeric" value={f.fc} onChange={set("fc")} />
        <Input label="FR (rpm)" type="number" inputMode="numeric" value={f.fr} onChange={set("fr")} />
        <Input label="T° (°C)" type="number" step="any" inputMode="decimal" value={f.temp} onChange={set("temp")} />
        <Input label="TLLC (s)" type="number" step="any" inputMode="decimal" value={f.tllc} onChange={set("tllc")} />
        <Input label="Dolor (0–10)" type="number" min="0" max="10" inputMode="numeric" value={f.dolor} onChange={set("dolor")} />
        <Input label="Mucosas" value={f.mucosas} onChange={set("mucosas")} wrapClass="col-span-2 md:col-span-3" placeholder="Rosas, pálidas, ictéricas, cianóticas…" />
        <TextArea label="Notas" rows={2} value={f.notes} onChange={set("notes")} wrapClass="col-span-2 md:col-span-3" />
      </div>
      <div className="mt-4 space-y-3">
        <ErrorNote>{invalid ?? save.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button busy={save.busy} disabled={!level} onClick={submit}>
            Guardar triage
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function SoapModal({ visitId, last, onClose }: { visitId: string; last?: Visit["soap_notes"][number]; onClose: () => void }) {
  const [f, setF] = useState({ subjective: "", objective: "", assessment: "", plan: "", dx_presuntivo: last?.dx_presuntivo ?? "", dx_definitivo: last?.dx_definitivo ?? "" });
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const save = useAction(() => saveSoap(db(), visitId, f), { onDone: onClose });
  const empty = !Object.values(f).some((v) => v.trim());
  return (
    <Modal open onClose={onClose} title="Nota de consulta" wide>
      <div className="grid gap-3 md:grid-cols-2">
        <TextArea label="S · Subjetivo" hint="Lo que cuenta el tutor: historia, signos, duración." rows={4} autoFocus value={f.subjective} onChange={set("subjective")} />
        <TextArea label="O · Objetivo" hint="Examen físico y resultados." rows={4} value={f.objective} onChange={set("objective")} />
        <TextArea label="A · Análisis" hint="Interpretación y diferenciales." rows={4} value={f.assessment} onChange={set("assessment")} />
        <TextArea label="P · Plan" hint="Estudios, tratamiento, siguiente paso." rows={4} value={f.plan} onChange={set("plan")} />
        <Input label="Dx presuntivo" value={f.dx_presuntivo} onChange={set("dx_presuntivo")} />
        <Input label="Dx definitivo" value={f.dx_definitivo} onChange={set("dx_definitivo")} />
      </div>
      <div className="mt-4 space-y-3">
        <ErrorNote>{save.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button busy={save.busy} disabled={empty} onClick={() => save.run(undefined)}>
            Guardar nota
          </Button>
        </div>
        <p className="text-right text-xs text-muted">Las notas no se editan después: si algo cambia, agrega otra nota.</p>
      </div>
    </Modal>
  );
}

function AdmitModal({ visit, onClose, onDone }: { visit: Visit; onClose: () => void; onDone: (hospId: string) => void }) {
  const cages = useQuery({ queryKey: ["cages"], queryFn: () => listCages(db()) });
  const lastTriage = [...visit.triage].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const lastNote = [...visit.soap_notes].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const [cage, setCage] = useState("");
  const [weight, setWeight] = useState(lastTriage?.weight_kg ? String(lastTriage.weight_kg) : "");
  const [dx, setDx] = useState(lastNote?.dx_presuntivo ?? "");
  const [obs, setObs] = useState("");
  const free = (cages.data ?? []).filter((c) => !c.hospitalizations.some((h) => !h.ended_at));
  const save = useAction(
    () => admitPatient(db(), visit.id, { cage_id: cage || null, weight_kg: weight ? Number(weight) : null, dx_presuntivo: dx, observations: obs }),
    { onDone: (r) => onDone(r.id!) },
  );
  return (
    <Modal open onClose={onClose} title={`Hospitalizar a ${visit.patient.name}`}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Select label="Jaula" value={cage} onChange={setCage} placeholder={free.length ? "Sin asignar" : "No hay jaulas libres"} options={free.map((c) => ({ value: c.id, label: c.area ? `${c.name} · ${c.area}` : c.name }))} />
          <Input label="Peso (kg)" type="number" step="any" min="0" inputMode="decimal" value={weight} onChange={setWeight} hint="Necesario para calcular mg/kg." />
        </div>
        <Input label="Dx presuntivo" value={dx} onChange={setDx} />
        <TextArea label="Observaciones" value={obs} onChange={setObs} placeholder="Ayuno, cuidados especiales, qué avisar…" />
        <ErrorNote>{save.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button busy={save.busy} onClick={() => save.run(undefined)}>
            Hospitalizar y abrir orden
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function DischargeModal({ visitId, hospitalized, onClose }: { visitId: string; hospitalized: boolean; onClose: () => void }) {
  const [f, setF] = useState({ outcome: "alta" as Enums<"discharge_outcome">, summary: "", home_instructions: "", medications: "", recheck_date: "", followup_call_date: "" });
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const died = f.outcome === "fallecido" || f.outcome === "eutanasia";
  const save = useAction(
    () => dischargePatient(db(), visitId, { ...f, recheck_date: died ? null : f.recheck_date || null, followup_call_date: died ? null : f.followup_call_date || null }),
    { onDone: onClose },
  );
  return (
    <Modal open onClose={onClose} title="Dar de alta" wide>
      {hospitalized ? <p className="mb-3 rounded-lg bg-accent-soft px-3 py-2 text-sm">Se cerrará la hospitalización y se terminarán todas sus indicaciones activas.</p> : null}
      <div className="grid gap-3 md:grid-cols-2">
        <Select label="Tipo de egreso" value={f.outcome} onChange={(v) => set("outcome")(v)} options={OUTCOMES} wrapClass="md:col-span-2" />
        <TextArea label="Resumen de la atención" rows={3} value={f.summary} onChange={set("summary")} wrapClass="md:col-span-2" />
        {!died ? (
          <>
            <TextArea label="Indicaciones para casa" rows={4} value={f.home_instructions} onChange={set("home_instructions")} placeholder="Dieta, reposo, cuidados, signos de alarma…" />
            <TextArea label="Medicamentos para casa" rows={4} value={f.medications} onChange={set("medications")} placeholder="Nombre, dosis, cada cuánto y por cuántos días" />
            <Input label="Fecha de revisión" type="date" value={f.recheck_date} onChange={set("recheck_date")} hint="Crea un recordatorio de revisión." />
            <Input label="Llamada de seguimiento" type="date" value={f.followup_call_date} onChange={set("followup_call_date")} hint="Crea un recordatorio para llamar al tutor." />
          </>
        ) : null}
      </div>
      <div className="mt-4 space-y-3">
        <ErrorNote>{save.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button busy={save.busy} onClick={() => save.run(undefined)}>
            Confirmar egreso
          </Button>
        </div>
      </div>
    </Modal>
  );
}
