"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { listAccessLog, listStaff, q } from "@mvz/db";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { Badge, Loading, PageHeader, Select, Table, type Tone } from "@/components/ui";

const TABLES: Record<string, string> = {
  administrations: "Aplicaciones", treatment_orders: "Indicaciones", hospitalizations: "Hospitalizaciones", visits: "Visitas", triage: "Triage",
  soap_notes: "Notas de consulta", discharges: "Altas", patients: "Pacientes", owners: "Tutores", staff: "Personal", supplies_used: "Material",
  followups: "Seguimientos", consents: "Consentimientos", catalog_medications: "Medicamentos",
};
const ACCESS = "accesos";
const ACTION: Record<string, { label: string; tone: Tone }> = {
  INSERT: { label: "Creó", tone: "success" }, UPDATE: { label: "Modificó", tone: "info" }, DELETE: { label: "Eliminó", tone: "danger" },
  login: { label: "Inició sesión", tone: "brand" }, logout: { label: "Cerró sesión", tone: "neutral" },
  user_updated_password: { label: "Cambió contraseña", tone: "warning" }, user_recovery_requested: { label: "Pidió recuperar contraseña", tone: "warning" },
};
const LIMIT = 200;

type Row = { key: string; at: string; staffId: string | null; fallback: string; action: string; record: string; detail: string };

function changes(old: Record<string, unknown> | null, next: Record<string, unknown> | null): string {
  if (old && next) {
    const keys = Object.keys(next).filter((k) => JSON.stringify(old[k]) !== JSON.stringify(next[k]) && !["updated_at"].includes(k));
    return keys.map((k) => `${k}: ${fmt(old[k])} → ${fmt(next[k])}`).join(" · ");
  }
  const row = next ?? old ?? {};
  return ["name", "full_name", "status", "level", "reason", "quantity", "value", "note"].filter((k) => row[k] != null).map((k) => `${k}: ${fmt(row[k])}`).join(" · ");
}
const fmt = (v: unknown) => (v == null ? "∅" : typeof v === "string" && v.length > 40 ? `${v.slice(0, 40)}…` : String(v));

async function loadChanges(table: string): Promise<Row[]> {
  let query = db().from("audit_log").select("*").order("at", { ascending: false }).limit(LIMIT);
  if (table) query = query.eq("table_name", table);
  return (await q(query)).map((r) => ({
    key: `c${r.id}`, at: r.at, staffId: r.actor_staff, fallback: "—", action: r.action,
    record: TABLES[r.table_name] ?? r.table_name, detail: changes(r.old_data as never, r.new_data as never),
  }));
}

async function loadAccess(): Promise<Row[]> {
  return (await listAccessLog(db(), LIMIT)).map((r, i) => ({
    key: `a${i}-${r.at}`, at: r.at, staffId: r.staff_id, fallback: r.email ?? "—", action: r.action,
    record: "Acceso", detail: [r.ip && `IP ${r.ip}`, r.email].filter(Boolean).join(" · "),
  }));
}

export default function AuditPage() {
  const [filter, setFilter] = useState("");
  const staff = useQuery({ queryKey: ["staff", "all"], queryFn: () => listStaff(db(), { includeInactive: true }) });
  const log = useQuery({
    queryKey: ["audit", filter],
    queryFn: async () => {
      if (filter === ACCESS) return loadAccess();
      if (filter) return loadChanges(filter);
      const [c, a] = await Promise.all([loadChanges(""), loadAccess()]);
      return [...c, ...a].sort((x, y) => Date.parse(y.at) - Date.parse(x.at)).slice(0, LIMIT);
    },
  });
  const who = (r: Row) => staff.data?.find((s) => s.id === r.staffId)?.full_name ?? r.fallback;
  return (
    <>
      <PageHeader title="Auditoría" subtitle="Últimos 200 cambios y accesos: quién hizo qué, cuándo y desde dónde." />
      <Select
        label="Filtrar por tipo de registro" value={filter} onChange={setFilter} placeholder="Todos" wrapClass="mb-4 max-w-xs"
        options={[{ value: ACCESS, label: "Accesos (inicios de sesión)" }, ...Object.entries(TABLES).map(([value, label]) => ({ value, label }))]}
      />
      {log.isPending ? <Loading /> : log.isError ? <p className="text-sm text-danger">{log.error.message}</p> : (
        <Table head={["Cuándo", "Quién", "Acción", "Registro", "Detalle"]}>
          {log.data.map((r) => {
            const a = ACTION[r.action];
            return (
              <tr key={r.key}>
                <td className="whitespace-nowrap">{fmtDateTime(r.at)}</td>
                <td className="whitespace-nowrap">{who(r)}</td>
                <td><Badge tone={a?.tone}>{a?.label ?? r.action}</Badge></td>
                <td>{r.record}</td>
                <td className="max-w-xl break-words text-xs text-muted">{r.detail}</td>
              </tr>
            );
          })}
        </Table>
      )}
    </>
  );
}
