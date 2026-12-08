"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { LATE_AFTER_MIN, addDays, clinicalDayOf, clinicalDayRange } from "@mvz/core";
import { q } from "@mvz/db";
import { db } from "@/lib/db";
import { fmtDateTime, fmtDayShort } from "@/lib/format";
import { Button, Card, Empty, Input, Loading, PageHeader, Table } from "@/components/ui";

function downloadCsv(name: string, head: string[], rows: (string | number | null)[][]) {
  const esc = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [head, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

async function loadReport(from: string, to: string) {
  const start = clinicalDayRange(from).start.toISOString();
  const end = clinicalDayRange(to).end.toISOString();
  const [supplies, adms, hosps] = await Promise.all([
    q(db().from("supplies_used").select("day, quantity, supply:catalog_supplies(name), hosp:hospitalizations(patient:patients(name))").gte("day", from).lte("day", to).gt("quantity", 0).order("day")),
    q(db().from("administrations").select("id, scheduled_at, done_at, status, note, by:staff(full_name), order:treatment_orders(name, kind), hosp:hospitalizations(patient:patients(name))")
      .gte("scheduled_at", start).lt("scheduled_at", end).order("scheduled_at").limit(5000)),
    q(db().from("hospitalizations").select("id, admitted_at, ended_at, dx_presuntivo, patient:patients(name, species)").lt("admitted_at", end).or(`ended_at.is.null,ended_at.gte.${start}`).order("admitted_at")),
  ]);
  const now = Date.now();
  const lateMs = LATE_AFTER_MIN * 60_000;
  const issues = adms.flatMap((a) => {
    const sched = new Date(a.scheduled_at).getTime();
    if (a.status === "omitida") return [{ ...a, issue: "Omitida", delay: null as number | null }];
    if (a.status === "aplicada" && a.done_at && new Date(a.done_at).getTime() - sched > lateMs) return [{ ...a, issue: "Tardía", delay: Math.round((new Date(a.done_at).getTime() - sched) / 60_000) }];
    if (a.status === "pendiente" && now - sched > lateMs) return [{ ...a, issue: "Sin registrar", delay: Math.round((now - sched) / 60_000) }];
    return [];
  });
  const done = adms.filter((a) => a.status !== "pendiente" || now - new Date(a.scheduled_at).getTime() > lateMs).length;
  return { supplies, issues, hosps, totalDue: done };
}

export default function ReportsPage() {
  const today = clinicalDayOf(new Date());
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const valid = from <= to && addDays(from, 92) >= to;
  const report = useQuery({ queryKey: ["report", from, to], queryFn: () => loadReport(from, to), enabled: valid });
  const r = report.data;

  const bySupply = new Map<string, number>();
  r?.supplies.forEach((s) => bySupply.set(s.supply.name, (bySupply.get(s.supply.name) ?? 0) + s.quantity));
  const onTime = r && r.totalDue ? Math.round(((r.totalDue - r.issues.length) / r.totalDue) * 100) : null;
  const stays = r?.hosps.filter((h) => h.ended_at).map((h) => (new Date(h.ended_at!).getTime() - new Date(h.admitted_at).getTime()) / 86_400_000) ?? [];

  return (
    <>
      <PageHeader title="Reportes" subtitle="Material para cobro, cumplimiento de la orden terapéutica y ocupación." />
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <Input label="Desde" type="date" value={from} max={to} onChange={setFrom} />
        <Input label="Hasta" type="date" value={to} min={from} max={addDays(today, 1)} onChange={setTo} />
        {!valid ? <p className="pb-2 text-sm text-danger">Elige un rango de hasta 3 meses.</p> : null}
      </div>
      {!valid ? null : report.isPending ? <Loading /> : !r ? <Empty title="No se pudo cargar el reporte" /> : (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="p-5"><p className="text-sm text-muted">Hospitalizaciones en el periodo</p><p className="mt-1 text-4xl font-bold">{r.hosps.length}</p></Card>
            <Card className="p-5"><p className="text-sm text-muted">Estancia promedio (egresados)</p><p className="mt-1 text-4xl font-bold">{stays.length ? `${(stays.reduce((a, b) => a + b, 0) / stays.length).toFixed(1)} d` : "—"}</p></Card>
            <Card className="p-5"><p className="text-sm text-muted">Aplicaciones a tiempo</p><p className="mt-1 text-4xl font-bold">{onTime != null ? `${onTime}%` : "—"}</p><p className="text-xs text-muted">{r.issues.length} con incidencia de {r.totalDue}</p></Card>
          </div>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">Material consumido</h2>
              <Button variant="secondary" size="sm" disabled={!r.supplies.length} onClick={() => downloadCsv(`material_${from}_${to}.csv`, ["Día", "Paciente", "Material", "Cantidad"], r.supplies.map((s) => [s.day, s.hosp.patient.name, s.supply.name, s.quantity]))}>
                Descargar CSV
              </Button>
            </div>
            {r.supplies.length ? (
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="p-5">
                  <p className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">Total</p>
                  <ul className="space-y-1 text-sm">{[...bySupply].map(([name, n]) => <li key={name} className="flex justify-between"><span>{name}</span><span className="font-bold tabular-nums">{n}</span></li>)}</ul>
                </Card>
                <div className="lg:col-span-2">
                  <Table head={["Día", "Paciente", "Material", "Cant."]}>
                    {r.supplies.map((s, i) => <tr key={i}><td>{fmtDayShort(s.day)}</td><td className="font-semibold">{s.hosp.patient.name}</td><td>{s.supply.name}</td><td className="tabular-nums">{s.quantity}</td></tr>)}
                  </Table>
                </div>
              </div>
            ) : <Empty title="Sin material registrado en el periodo" />}
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">Aplicaciones omitidas, tardías o sin registrar</h2>
              <Button variant="secondary" size="sm" disabled={!r.issues.length} onClick={() => downloadCsv(`incidencias_${from}_${to}.csv`, ["Programada", "Paciente", "Indicación", "Incidencia", "Retraso (min)", "Quién", "Nota"], r.issues.map((a) => [fmtDateTime(a.scheduled_at), a.hosp.patient.name, a.order.name, a.issue, a.delay, a.by?.full_name ?? "", a.note]))}>
                Descargar CSV
              </Button>
            </div>
            <p className="mb-3 text-sm text-muted">Tardía = registrada más de {LATE_AFTER_MIN} min después de su hora.</p>
            {r.issues.length ? (
              <Table head={["Programada", "Paciente", "Indicación", "Incidencia", "Retraso", "Quién", "Nota"]}>
                {r.issues.map((a) => <tr key={a.id}><td className="whitespace-nowrap">{fmtDateTime(a.scheduled_at)}</td><td className="font-semibold">{a.hosp.patient.name}</td><td>{a.order.name}</td><td>{a.issue}</td><td>{a.delay != null ? `${a.delay} min` : "—"}</td><td>{a.by?.full_name ?? "—"}</td><td className="text-muted">{a.note ?? ""}</td></tr>)}
              </Table>
            ) : <Empty title="Sin incidencias en el periodo" />}
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">Hospitalizaciones</h2>
              <Button variant="secondary" size="sm" disabled={!r.hosps.length} onClick={() => downloadCsv(`hospitalizaciones_${from}_${to}.csv`, ["Paciente", "Especie", "Dx presuntivo", "Ingreso", "Egreso"], r.hosps.map((h) => [h.patient.name, h.patient.species, h.dx_presuntivo, fmtDateTime(h.admitted_at), h.ended_at ? fmtDateTime(h.ended_at) : "En curso"]))}>
                Descargar CSV
              </Button>
            </div>
            {r.hosps.length ? (
              <Table head={["Paciente", "Dx presuntivo", "Ingreso", "Egreso"]}>
                {r.hosps.map((h) => <tr key={h.id}><td className="font-semibold">{h.patient.name} <span className="font-normal text-muted">· {h.patient.species}</span></td><td>{h.dx_presuntivo ?? "—"}</td><td>{fmtDateTime(h.admitted_at)}</td><td>{h.ended_at ? fmtDateTime(h.ended_at) : "En curso"}</td></tr>)}
              </Table>
            ) : <Empty title="Sin hospitalizaciones en el periodo" />}
          </section>
        </div>
      )}
    </>
  );
}
