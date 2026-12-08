"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { SEXES, SPECIES, ownerSchema, patientSchema, type OwnerInput, type PatientInput } from "@mvz/core";
import { createOwner, createPatient, createVisit, searchPatients } from "@mvz/db";
import { db } from "@/lib/db";
import { useAction } from "@/lib/hooks";
import { useAuth } from "@/app/providers";
import { Badge, Button, ErrorNote, Input, Modal, Select, TextArea } from "./ui";

type Picked = { patientId: string; patientName: string; ownerName: string };
type Step = { name: "buscar" } | { name: "nuevo"; ownerId?: string; ownerName?: string } | { name: "motivo"; picked: Picked };

/** Registro de llegada: buscar al paciente, o dar de alta tutor y mascota, y capturar el motivo. */
export function NewVisitModal({ onClose, onCreated }: { onClose: () => void; onCreated?: (visitId: string) => void }) {
  const [step, setStep] = useState<Step>({ name: "buscar" });
  const title = step.name === "buscar" ? "Registrar llegada" : step.name === "nuevo" ? (step.ownerId ? `Nueva mascota de ${step.ownerName}` : "Nuevo tutor y paciente") : `Motivo de visita · ${step.picked.patientName}`;
  return (
    <Modal open onClose={onClose} title={title} wide>
      {step.name === "buscar" ? <SearchStep onPick={(picked) => setStep({ name: "motivo", picked })} onNew={(o) => setStep({ name: "nuevo", ...o })} /> : null}
      {step.name === "nuevo" ? <NewPatientStep ownerId={step.ownerId} onBack={() => setStep({ name: "buscar" })} onPick={(picked) => setStep({ name: "motivo", picked })} /> : null}
      {step.name === "motivo" ? <ReasonStep picked={step.picked} onBack={() => setStep({ name: "buscar" })} onDone={(id) => (onCreated ? onCreated(id) : onClose())} /> : null}
    </Modal>
  );
}

function SearchStep({ onPick, onNew }: { onPick: (p: Picked) => void; onNew: (o: { ownerId?: string; ownerName?: string }) => void }) {
  const [term, setTerm] = useState("");
  const results = useQuery({ queryKey: ["search-patients", term], queryFn: () => searchPatients(db(), term), enabled: term.trim().length >= 2 });
  return (
    <div className="space-y-4">
      <Input label="Buscar por mascota, tutor o teléfono" autoFocus value={term} onChange={setTerm} placeholder="Ej. Mía, Carmen o 555…" />
      {results.data?.length ? (
        <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-xl border border-line">
          {results.data.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div>
                <p className="font-semibold">
                  {p.name} <span className="font-normal text-muted">· {[p.species, p.breed].filter(Boolean).join(", ")}</span> {p.deceased ? <Badge tone="neutral">Fallecido</Badge> : null}
                </p>
                <p className="text-sm text-muted">
                  {p.owner.full_name} · {p.owner.phone}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => onNew({ ownerId: p.owner.id, ownerName: p.owner.full_name })}>
                  + Otra mascota
                </Button>
                <Button size="sm" disabled={p.deceased} onClick={() => onPick({ patientId: p.id, patientName: p.name, ownerName: p.owner.full_name })}>
                  Registrar visita
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : term.trim().length >= 2 && results.isSuccess ? (
        <p className="text-sm text-muted">Sin coincidencias. Puedes darlo de alta como paciente nuevo.</p>
      ) : null}
      <div className="flex justify-end">
        <Button variant="secondary" onClick={() => onNew({})}>
          Paciente nuevo
        </Button>
      </div>
    </div>
  );
}

const emptyOwner = { full_name: "", phone: "", phone_alt: "", email: "", address: "", privacy_accepted: false };
const emptyPatient = { name: "", species: "Canino", breed: "", sex: "Macho", neutered: false, birth_date: "", color: "", microchip: "", allergies: "" };

function NewPatientStep({ ownerId, onBack, onPick }: { ownerId?: string; onBack: () => void; onPick: (p: Picked) => void }) {
  const [o, setO] = useState(emptyOwner);
  const [p, setP] = useState(emptyPatient);
  const [invalid, setInvalid] = useState<string | null>(null);

  const save = useAction(
    async () => {
      const patient = patientSchema.parse({ ...p, birth_date: p.birth_date || undefined }) as PatientInput;
      let id = ownerId;
      let ownerName = "";
      if (!id) {
        const owner = await createOwner(db(), ownerSchema.parse(o) as OwnerInput);
        id = owner.id;
        ownerName = owner.full_name;
      }
      const created = await createPatient(db(), id, patient);
      return { patientId: created.id, patientName: created.name, ownerName };
    },
    { onDone: onPick },
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const checks = [patientSchema.safeParse({ ...p, birth_date: p.birth_date || undefined }), ...(ownerId ? [] : [ownerSchema.safeParse(o)])];
    const bad = checks.find((c) => !c.success);
    if (bad && !bad.success) return setInvalid(`${bad.error.issues[0]!.path.join(".")}: ${bad.error.issues[0]!.message}`);
    if (!ownerId && !o.privacy_accepted) return setInvalid("El tutor debe aceptar el aviso de privacidad.");
    setInvalid(null);
    save.run(undefined);
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {!ownerId ? (
        <fieldset>
          <legend className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">Tutor</legend>
          <div className="grid gap-3 md:grid-cols-2">
            <Input label="Nombre completo" required autoFocus value={o.full_name} onChange={(v) => setO({ ...o, full_name: v })} />
            <Input label="Teléfono" required type="tel" inputMode="tel" value={o.phone} onChange={(v) => setO({ ...o, phone: v })} />
            <Input label="Teléfono alterno" type="tel" value={o.phone_alt} onChange={(v) => setO({ ...o, phone_alt: v })} />
            <Input label="Correo" type="email" value={o.email} onChange={(v) => setO({ ...o, email: v })} />
            <Input label="Domicilio" wrapClass="md:col-span-2" value={o.address} onChange={(v) => setO({ ...o, address: v })} />
          </div>
          <label className="mt-3 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--mvz-brand)]" checked={o.privacy_accepted} onChange={(e) => setO({ ...o, privacy_accepted: e.target.checked })} />
            El tutor leyó y acepta el aviso de privacidad.
          </label>
        </fieldset>
      ) : null}
      <fieldset>
        <legend className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">Paciente</legend>
        <div className="grid gap-3 md:grid-cols-3">
          <Input label="Nombre" required autoFocus={!!ownerId} value={p.name} onChange={(v) => setP({ ...p, name: v })} />
          <Select label="Especie" value={p.species} onChange={(v) => setP({ ...p, species: v })} options={SPECIES} />
          <Input label="Raza" value={p.breed} onChange={(v) => setP({ ...p, breed: v })} />
          <Select label="Sexo" value={p.sex} onChange={(v) => setP({ ...p, sex: v })} options={SEXES} />
          <Input label="Fecha de nacimiento" type="date" value={p.birth_date} onChange={(v) => setP({ ...p, birth_date: v })} hint="Aproximada si no se sabe." />
          <Input label="Color / señas" value={p.color} onChange={(v) => setP({ ...p, color: v })} />
          <Input label="Microchip" value={p.microchip} onChange={(v) => setP({ ...p, microchip: v })} />
          <Input label="Alergias" wrapClass="md:col-span-2" value={p.allergies} onChange={(v) => setP({ ...p, allergies: v })} />
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--mvz-brand)]" checked={p.neutered} onChange={(e) => setP({ ...p, neutered: e.target.checked })} />
          Esterilizado
        </label>
      </fieldset>
      <ErrorNote>{invalid ?? save.error}</ErrorNote>
      <div className="flex justify-between">
        <Button variant="secondary" onClick={onBack}>
          ← Buscar
        </Button>
        <Button type="submit" busy={save.busy}>
          Guardar y continuar
        </Button>
      </div>
    </form>
  );
}

function ReasonStep({ picked, onBack, onDone }: { picked: Picked; onBack: () => void; onDone: (visitId: string) => void }) {
  const { me } = useAuth();
  const [reason, setReason] = useState("");
  const save = useAction(() => createVisit(db(), picked.patientId, reason, me?.id), { onDone: (v) => onDone(v.id) });
  return (
    <div className="space-y-4">
      <TextArea label="¿Por qué viene hoy?" autoFocus rows={3} value={reason} onChange={setReason} placeholder="Ej. Vómito desde ayer, no quiere comer" />
      <ErrorNote>{save.error}</ErrorNote>
      <div className="flex justify-between">
        <Button variant="secondary" onClick={onBack}>
          ← Cambiar paciente
        </Button>
        <Button busy={save.busy} disabled={reason.trim().length < 3} onClick={() => save.run(undefined)}>
          Registrar llegada
        </Button>
      </div>
    </div>
  );
}
