"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { TRIAGE_INFO, VISIT_STATUS_LABEL, waitExceeded, type TriageLevel } from "@mvz/core";
import { triageColors } from "@mvz/ui-tokens";
import { fetchQueue } from "@mvz/db";
import { db } from "@/lib/db";
import { waited } from "@/lib/format";
import { useNow, useRealtime } from "@/lib/hooks";
import { Badge, Card, Empty, ErrorNote, Loading } from "./ui";

export function TriageBadge({ level }: { level: TriageLevel | null }) {
  if (!level) return <Badge tone="neutral">Sin triage</Badge>;
  const c = triageColors[level];
  return (
    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: c.bg, color: c.fg }}>
      {TRIAGE_INFO[level].label}
    </span>
  );
}

export function useQueue() {
  useRealtime(["visits"]);
  return useQuery({ queryKey: ["queue"], queryFn: () => fetchQueue(db()) });
}

export function Queue() {
  const now = useNow();
  const queue = useQueue();
  if (queue.isPending) return <Loading />;
  if (queue.isError) return <ErrorNote>No se pudo cargar la sala de espera.</ErrorNote>;
  if (!queue.data.length) return <Empty title="Sala de espera vacía">Registra la llegada de un paciente para empezar.</Empty>;
  return (
    <ul className="space-y-3">
      {queue.data.map((v) => {
        const late = waitExceeded({ level: v.triage_level, arrivedAt: new Date(v.arrived_at) }, now) && v.status !== "consulta";
        return (
          <li key={v.id}>
            <Link href={`/visitas/${v.id}`} className="block rounded-2xl">
              <Card className="flex flex-wrap items-center justify-between gap-3 p-4 transition hover:shadow-md">
                <div className="min-w-0">
                  <p className="text-lg font-bold">
                    {v.patient.name} <span className="text-sm font-normal text-muted">· {[v.patient.species, v.patient.breed].filter(Boolean).join(", ")}</span>
                  </p>
                  <p className="truncate text-sm">{v.reason}</p>
                  <p className="text-xs text-muted">
                    {v.patient.owner.full_name} · {v.patient.owner.phone}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <TriageBadge level={v.triage_level} />
                  <Badge tone={v.status === "consulta" ? "brand" : "neutral"}>
                    {VISIT_STATUS_LABEL[v.status]}
                    {v.status === "consulta" && v.mvz ? ` · ${v.mvz.initials}` : ""}
                  </Badge>
                  <span className={late ? "text-xs font-bold text-danger" : "text-xs text-muted"}>
                    Espera: {waited(v.arrived_at, now)}
                    {late ? " · excede lo recomendado" : ""}
                  </span>
                </div>
              </Card>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
