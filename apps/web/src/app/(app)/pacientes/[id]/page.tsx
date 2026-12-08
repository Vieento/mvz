"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { SEXES, SPECIES, VISIT_STATUS_LABEL } from "@mvz/core";
import { fetchPatient, fetchPatientHistory, updateOwner, updatePatient } from "@mvz/db";
import { db } from "@/lib/db";
import { age, sexText, fmtDateTime, fmtDayShort } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import { TriageBadge } from "@/components/queue";
import { Badge, Button, Card, Empty, ErrorNote, Input, Loading, Modal, Select } from "@/components/ui";

type Patient = Awaited<ReturnType<typeof fetchPatient>>;

export default function PatientPage() {
  const { id } = useParams<{ id: string }>();
  const patient = useQuery({ queryKey: ["patient", id], queryFn: () => fetchPatient(db(), id) });
  const history = useQuery({ queryKey: ["patient-history", id], queryFn: () => fetchPatientHistory(db(), id) });
  const [editing, setEditing] = useState(false);

  if (patient.isPending) return <Loading />;
  if (patient.isError) return <ErrorNote>No se encontró el expediente.</ErrorNote>;
  const p = patient.data;

  return (
    <div className="max-w-4xl">
      <Link href="/pacientes" className="mb-3 inline-block text-sm font-semibold text-brand-dark hover:underline">
        ← Expedientes
      </Link>
      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">
              {p.name} {p.deceased ? <Badge>Fallecido</Badge> : null}
            </h1>
            <p className="text-sm text-muted">{[p.species, p.breed, sexText(p), age(p.birth_date), p.color].filter(Boolean).join(" · ")}</p>
            {p.microchip ? <p className="text-sm text-muted">Microchip: {p.microchip}</p> : null}
            {p.allergies ? <p className="mt-1 text-sm font-semibold text-danger">⚠ Alergias: {p.allergies}</p> : null}
          </div>
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Editar
          </Button>
        </div>
        <div className="mt-4 border-t border-line pt-4 text-sm">
          <p className="text-xs uppercase tracking-wide text-muted">Tutor</p>
          <p className="font-semibold">{p.owner.full_name}</p>
          <p>{[p.owner.phone, p.owner.phone_alt, p.owner.email].filter(Boolean).join(" · ")}</p>
          {p.owner.address ? <p className="text-muted">{p.owner.address}</p> : null}
          <p className="mt-1 text-xs text-muted">{p.owner.privacy_accepted_at ? `Aviso de privacidad aceptado el ${fmtDateTime(p.owner.privacy_accepted_at)}` : "Aviso de privacidad pendiente"}</p>
        </div>
      </Card>

      <h2 className="mb-3 text-lg font-bold">Historial</h2>
      {history.isPending ? <Loading /> : !history.data?.length ? <Empty title="Sin visitas registradas" /> : (
        <ol className="space-y-3 border-l-2 border-line pl-5">
          {history.data.map((v) => {
            const dx = v.soap_notes.map((n) => n.dx_definitivo || n.dx_presuntivo).find(Boolean) ?? v.hospitalizations?.dx_presuntivo;
            return (
              <li key={v.id} className="relative">
                <span className="absolute -left-[27px] top-5 size-3 rounded-full bg-brand" aria-hidden />
                <Link href={`/visitas/${v.id}`} className="block rounded-2xl">
                  <Card className="p-4 transition hover:shadow-md">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">{fmtDateTime(v.arrived_at)}</p>
                      <div className="flex items-center gap-2">
                        <TriageBadge level={v.triage_level} />
                        <Badge tone={v.status === "alta" ? "success" : "brand"}>{VISIT_STATUS_LABEL[v.status]}</Badge>
                      </div>
                    </div>
                    <p className="mt-1 text-sm">{v.reason}</p>
                    {dx ? <p className="text-sm font-medium">Dx: {dx}</p> : null}
                    <p className="mt-1 text-xs text-muted">
                      {[v.mvz?.full_name, v.hospitalizations ? `Hospitalizado ${fmtDateTime(v.hospitalizations.admitted_at)}${v.hospitalizations.ended_at ? ` → ${fmtDateTime(v.hospitalizations.ended_at)}` : " (en curso)"}` : null, v.discharges?.recheck_date ? `Revisión ${fmtDayShort(v.discharges.recheck_date)}` : null].filter(Boolean).join(" · ")}
                    </p>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
      {editing ? <EditModal p={p} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}

function EditModal({ p, onClose }: { p: Patient; onClose: () => void }) {
  const [f, setF] = useState({ name: p.name, species: p.species, breed: p.breed ?? "", sex: p.sex, neutered: p.neutered, birth_date: p.birth_date ?? "", color: p.color ?? "", microchip: p.microchip ?? "", allergies: p.allergies ?? "" });
  const [o, setO] = useState({ full_name: p.owner.full_name, phone: p.owner.phone, phone_alt: p.owner.phone_alt ?? "", email: p.owner.email ?? "", address: p.owner.address ?? "" });
  const nul = (v: string) => (v.trim() ? v.trim() : null);
  const save = useAction(
    async () => {
      await updatePatient(db(), p.id, { ...f, name: f.name.trim(), breed: nul(f.breed), birth_date: f.birth_date || null, color: nul(f.color), microchip: nul(f.microchip), allergies: nul(f.allergies) } as never);
      await updateOwner(db(), p.owner.id, { full_name: o.full_name.trim(), phone: o.phone.trim(), phone_alt: nul(o.phone_alt), email: nul(o.email), address: nul(o.address) } as never);
    },
    { onDone: onClose },
  );
  return (
    <Modal open onClose={onClose} title="Editar expediente" wide>
      <div className="grid gap-3 md:grid-cols-3">
        <Input label="Nombre" value={f.name} onChange={(v) => setF({ ...f, name: v })} />
        <Select label="Especie" value={f.species} onChange={(v) => setF({ ...f, species: v })} options={SPECIES} />
        <Input label="Raza" value={f.breed} onChange={(v) => setF({ ...f, breed: v })} />
        <Select label="Sexo" value={f.sex} onChange={(v) => setF({ ...f, sex: v })} options={SEXES} />
        <Input label="Nacimiento" type="date" value={f.birth_date} onChange={(v) => setF({ ...f, birth_date: v })} />
        <Input label="Color / señas" value={f.color} onChange={(v) => setF({ ...f, color: v })} />
        <Input label="Microchip" value={f.microchip} onChange={(v) => setF({ ...f, microchip: v })} />
        <Input label="Alergias" wrapClass="md:col-span-2" value={f.allergies} onChange={(v) => setF({ ...f, allergies: v })} />
        <label className="flex items-center gap-2 text-sm md:col-span-3">
          <input type="checkbox" className="size-4 accent-[var(--mvz-brand)]" checked={f.neutered} onChange={(e) => setF({ ...f, neutered: e.target.checked })} />
          Esterilizado
        </label>
      </div>
      <p className="mb-2 mt-5 text-sm font-bold uppercase tracking-wide text-muted">Tutor</p>
      <div className="grid gap-3 md:grid-cols-2">
        <Input label="Nombre completo" value={o.full_name} onChange={(v) => setO({ ...o, full_name: v })} />
        <Input label="Teléfono" value={o.phone} onChange={(v) => setO({ ...o, phone: v })} />
        <Input label="Teléfono alterno" value={o.phone_alt} onChange={(v) => setO({ ...o, phone_alt: v })} />
        <Input label="Correo" type="email" value={o.email} onChange={(v) => setO({ ...o, email: v })} />
        <Input label="Domicilio" wrapClass="md:col-span-2" value={o.address} onChange={(v) => setO({ ...o, address: v })} />
      </div>
      <div className="mt-4 space-y-3">
        <ErrorNote>{save.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button busy={save.busy} disabled={!f.name.trim() || !o.full_name.trim() || o.phone.trim().length < 7} onClick={() => save.run(undefined)}>
            Guardar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
