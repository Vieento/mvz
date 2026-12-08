"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { listStaff, q } from "@mvz/db";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { Badge, Loading, PageHeader, Select, Table } from "@/components/ui";

const TABLES: Record<string, string> = {
  administrations: "Aplicaciones", treatment_orders: "Indicaciones", hospitalizations: "Hospitalizaciones", visits: "Visitas", triage: "Triage",
  soap_notes: "Notas de consulta", discharges: "Altas", patients: "Pacientes", owners: "Tutores", staff: "Personal", supplies_used: "Material",
  followups: "Seguimientos", consents: "Consentimientos", catalog_medications: "Medicamentos",
};
const ACTION = { INSERT: { label: "Creó", tone: "success" }, UPDATE: { label: "Modificó", tone: "info" }, DELETE: { label: "Eliminó", tone: "danger" } } as const;

function changes(old: Record<string, unknown> | null, next: Record<string, unknown> | null): string {
  if (old && next) {
    const keys = Object.keys(next).filter((k) => JSON.stringify(old[k]) !== JSON.stringify(next[k]) && !["updated_at"].includes(k));
    return keys.map((k) => `${k}: ${fmt(old[k])} → ${fmt(next[k])}`).join(" · ");
  }
  const row = next ?? old ?? {};
  return ["name", "full_name", "status", "level", "reason", "quantity", "value", "note"].filter((k) => row[k] != null).map((k) => `${k}: ${fmt(row[k])}`).join(" · ");
}
const fmt = (v: unknown) => (v == null ? "∅" : typeof v === "string" && v.length > 40 ? `${v.slice(0, 40)}…` : String(v));

export default function AuditPage() {
  const [table, setTable] = useState("");
  const staff = useQuery({ queryKey: ["staff", "all"], queryFn: () => listStaff(db(), { includeInactive: true }) });
  const log = useQuery({
    queryKey: ["audit", table],
    queryFn: () => {
      let query = db().from("audit_log").select("*").order("at", { ascending: false }).limit(200);
      if (table) query = query.eq("table_name", table);
      return q(query);
    },
  });
  const who = (id: string | null) => staff.data?.find((s) => s.id === id)?.full_name ?? "—";
  return (
    <>
      <PageHeader title="Auditoría" subtitle="Últimos 200 cambios: quién hizo qué y cuándo." />
      <Select label="Filtrar por tipo de registro" value={table} onChange={setTable} placeholder="Todos" options={Object.entries(TABLES).map(([value, label]) => ({ value, label }))} wrapClass="mb-4 max-w-xs" />
      {log.isPending ? <Loading /> : (
        <Table head={["Cuándo", "Quién", "Acción", "Registro", "Detalle"]}>
          {log.data?.map((r) => {
            const a = ACTION[r.action as keyof typeof ACTION];
            return (
              <tr key={r.id}>
                <td className="whitespace-nowrap">{fmtDateTime(r.at)}</td>
                <td className="whitespace-nowrap">{who(r.actor_staff)}</td>
                <td><Badge tone={a?.tone}>{a?.label ?? r.action}</Badge></td>
                <td>{TABLES[r.table_name] ?? r.table_name}</td>
                <td className="max-w-xl break-words text-xs text-muted">{changes(r.old_data as never, r.new_data as never)}</td>
              </tr>
            );
          })}
        </Table>
      )}
    </>
  );
}
