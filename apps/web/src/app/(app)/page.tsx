"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { clinicalDayOf } from "@mvz/core";
import { listFollowups } from "@mvz/db";
import { db } from "@/lib/db";
import { fmtDay } from "@/lib/format";
import { useWhiteboard, Whiteboard } from "@/components/board";
import { Queue, useQueue } from "@/components/queue";
import { Card, PageHeader } from "@/components/ui";
import { useAuth } from "../providers";

function Stat({ label, value, tone, href }: { label: string; value: number | string; tone?: "danger"; href: string }) {
  return (
    <Link href={href} className="block rounded-2xl">
      <Card className="p-5 transition hover:shadow-md">
        <p className="text-sm text-muted">{label}</p>
        <p className={`mt-1 text-4xl font-bold tabular-nums ${tone === "danger" ? "text-danger" : ""}`}>{value}</p>
      </Card>
    </Link>
  );
}

export default function DashboardPage() {
  const { me } = useAuth();
  const today = clinicalDayOf(new Date());
  const queue = useQueue();
  const board = useWhiteboard();
  const followups = useQuery({ queryKey: ["followups", "due", today], queryFn: () => listFollowups(db(), { status: "pendiente", until: today }) });
  const late = board.data?.reduce((n, h) => n + h.tasks.filter((t) => t.urgency === "atrasada").length, 0) ?? 0;

  return (
    <>
      <PageHeader title={`Hola, ${me?.full_name.split(" ")[0] ?? ""}`} subtitle={<span className="inline-block first-letter:uppercase">{fmtDay(today)}</span>} />
      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="En sala de espera y consulta" value={queue.data?.length ?? "–"} href="/recepcion" />
        <Stat label="Hospitalizados" value={board.data?.length ?? "–"} href="/hospital" />
        <Stat label="Tareas atrasadas" value={board.data ? late : "–"} tone={late ? "danger" : undefined} href="/hospital" />
        <Stat label="Seguimientos para hoy" value={followups.data?.length ?? "–"} href="/seguimiento" />
      </div>
      <h2 className="mb-3 text-lg font-bold">Hospitalizados</h2>
      <Whiteboard />
      <h2 className="mb-3 mt-8 text-lg font-bold">Sala de espera</h2>
      <Queue />
    </>
  );
}
