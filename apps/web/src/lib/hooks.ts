"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { errorMessage } from "@mvz/db";
import { db } from "./db";

/** Mutación que al terminar refresca todas las consultas y expone el error ya traducido. */
export function useAction<A, R>(fn: (args: A) => Promise<R>, opts: { onDone?: (r: R) => void } = {}) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      qc.invalidateQueries();
      opts.onDone?.(r);
    },
  });
  return { run: m.mutate, busy: m.isPending, error: m.error ? errorMessage(m.error) : null, reset: m.reset };
}

/** Refresca las consultas cuando cambia alguna de las tablas (otra tablet, otro usuario). */
export function useRealtime(tables: string[]) {
  const qc = useQueryClient();
  const key = tables.join(",");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => qc.invalidateQueries(), 250);
    };
    // Nombre único: varios componentes pueden escuchar las mismas tablas a la vez.
    const channel = db().channel(`rt-${key}-${Math.random().toString(36).slice(2)}`);
    for (const table of key.split(",")) channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      db().removeChannel(channel);
    };
  }, [qc, key]);
}

/** Reloj que avanza cada medio minuto para recalcular atrasos sin recargar. */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
