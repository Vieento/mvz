"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ROLES, ROLE_LABEL, type Role } from "@mvz/core";
import { MvzError, listStaff, q, setPin, type Tables } from "@mvz/db";
import { db } from "@/lib/db";
import { useAction } from "@/lib/hooks";
import { Badge, Button, ErrorNote, Input, Loading, Modal, PageHeader, Select, Table } from "@/components/ui";

type Staff = Tables<"staff">;
const ROLE_OPTIONS = [...ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] })), { value: "dispositivo", label: "Tablet compartida" }];

export default function StaffPage() {
  const staff = useQuery({ queryKey: ["staff", "all"], queryFn: () => listStaff(db(), { includeInactive: true }) });
  const [edit, setEdit] = useState<Staff | "new" | null>(null);
  const [pin, setPinFor] = useState<Staff | null>(null);
  const [account, setAccount] = useState<Staff | null>(null);

  return (
    <>
      <PageHeader title="Personal" subtitle="Quién puede entrar y qué puede hacer. El PIN firma cada acción en la tablet." actions={<Button onClick={() => setEdit("new")}>+ Agregar persona</Button>} />
      {staff.isPending ? <Loading /> : (
        <Table head={["Nombre", "Rol", "Cédula", "PIN", "Cuenta", ""]}>
          {staff.data?.map((s) => (
            <tr key={s.id} className={s.active ? "" : "opacity-50"}>
              <td className="font-semibold">
                {s.full_name} <span className="font-normal text-muted">({s.initials})</span> {!s.active ? <Badge>Inactivo</Badge> : null}
              </td>
              <td>{ROLE_OPTIONS.find((r) => r.value === s.role)?.label}</td>
              <td>{s.cedula ?? "—"}</td>
              <td>{s.role === "dispositivo" ? "—" : s.has_pin ? <Badge tone="success">Asignado</Badge> : <Badge tone="warning">Falta</Badge>}</td>
              <td>{s.user_id ? <Badge tone="success">Con acceso</Badge> : <Badge>Solo PIN</Badge>}</td>
              <td className="space-x-1 whitespace-nowrap text-right">
                <Button variant="ghost" size="sm" onClick={() => setEdit(s)}>Editar</Button>
                {s.role !== "dispositivo" ? <Button variant="ghost" size="sm" onClick={() => setPinFor(s)}>PIN</Button> : null}
                <Button variant="ghost" size="sm" onClick={() => setAccount(s)}>Cuenta</Button>
              </td>
            </tr>
          ))}
        </Table>
      )}
      {edit ? <EditModal s={edit === "new" ? null : edit} onClose={() => setEdit(null)} /> : null}
      {pin ? <PinModal s={pin} onClose={() => setPinFor(null)} /> : null}
      {account ? <AccountModal s={account} onClose={() => setAccount(null)} /> : null}
    </>
  );
}

function EditModal({ s, onClose }: { s: Staff | null; onClose: () => void }) {
  const [f, setF] = useState({ full_name: s?.full_name ?? "", initials: s?.initials ?? "", role: (s?.role ?? "tecnico") as Role | "dispositivo", cedula: s?.cedula ?? "", active: s?.active ?? true });
  const save = useAction(
    async () => {
      const row = { full_name: f.full_name.trim(), initials: f.initials.trim().toUpperCase(), role: f.role, cedula: f.cedula.trim() || null, active: f.active };
      if (s) await q(db().from("staff").update(row).eq("id", s.id).select("id"));
      else await q(db().from("staff").insert(row).select("id"));
    },
    { onDone: onClose },
  );
  return (
    <Modal open onClose={onClose} title={s ? "Editar persona" : "Agregar persona"}>
      <div className="space-y-3">
        <Input label="Nombre completo" autoFocus value={f.full_name} onChange={(v) => setF({ ...f, full_name: v, initials: s || f.initials ? f.initials : "" })} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Iniciales" maxLength={4} value={f.initials} onChange={(v) => setF({ ...f, initials: v })} hint="Aparecen en cada palomita de la hoja." />
          <Select label="Rol" value={f.role} onChange={(v) => setF({ ...f, role: v as Role })} options={ROLE_OPTIONS} />
        </div>
        <Input label="Cédula profesional" value={f.cedula} onChange={(v) => setF({ ...f, cedula: v })} hint="Para MVZ." />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--mvz-brand)]" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
          Activo (desmarca cuando alguien deja la clínica; su historial se conserva)
        </label>
        <ErrorNote>{save.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button busy={save.busy} disabled={!f.full_name.trim() || !f.initials.trim()} onClick={() => save.run(undefined)}>Guardar</Button>
        </div>
      </div>
    </Modal>
  );
}

function PinModal({ s, onClose }: { s: Staff; onClose: () => void }) {
  const [pin, setPinValue] = useState("");
  const save = useAction(() => setPin(db(), s.id, pin), { onDone: onClose });
  return (
    <Modal open onClose={onClose} title={`PIN de ${s.full_name}`}>
      <p className="mb-3 text-sm text-muted">4 dígitos. Es personal: cada aplicación en la tablet queda firmada con él. Asignarlo de nuevo también desbloquea a la persona.</p>
      <Input label="Nuevo PIN" inputMode="numeric" maxLength={4} autoFocus autoComplete="off" value={pin} onChange={(v) => setPinValue(v.replace(/\D/g, ""))} />
      <div className="mt-4 space-y-3">
        <ErrorNote>{save.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button busy={save.busy} disabled={pin.length !== 4} onClick={() => save.run(undefined)}>Asignar PIN</Button>
        </div>
      </div>
    </Modal>
  );
}

function AccountModal({ s, onClose }: { s: Staff; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const save = useAction(
    async () => {
      const { data } = await db().auth.getSession();
      const res = await fetch("/api/staff-account", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ staffId: s.id, email, password }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new MvzError("cuenta", body.error ?? "No se pudo guardar la cuenta.");
    },
    { onDone: onClose },
  );
  return (
    <Modal open onClose={onClose} title={`Cuenta de ${s.full_name}`}>
      <p className="mb-3 text-sm text-muted">
        {s.user_id ? "Ya tiene acceso. Puedes cambiar su correo y contraseña." : s.role === "dispositivo" ? "Con esta cuenta inicia sesión la tablet." : "Crea su acceso al backoffice. Quien solo usa la tablet no necesita cuenta, solo PIN."}
      </p>
      <div className="space-y-3">
        <Input label="Correo" type="email" autoComplete="off" value={email} onChange={setEmail} />
        <Input label="Contraseña" type="text" autoComplete="off" value={password} onChange={setPassword} hint="Mínimo 10 caracteres. Entrégala en persona." />
        <ErrorNote>{save.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button busy={save.busy} disabled={!email.trim() || password.length < 10} onClick={() => save.run(undefined)}>{s.user_id ? "Actualizar cuenta" : "Crear cuenta"}</Button>
        </div>
      </div>
    </Modal>
  );
}
