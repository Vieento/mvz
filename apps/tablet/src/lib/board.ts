import { useQuery } from "@tanstack/react-query";
import type { TaskUrgency } from "@mvz/core";
import { colors } from "@mvz/ui-tokens";
import { fetchWhiteboard } from "@mvz/db";
import { db } from "./db";
import { useNow, useRealtime } from "./hooks";

export const URGENCY_LABEL: Record<TaskUrgency, string> = { atrasada: "Atrasado", ahora: "Toca ahora", proxima: "Próxima tarea", futura: "Al corriente", hecha: "Al corriente" };
export const STRIPE: Record<TaskUrgency, string> = { atrasada: colors.danger, ahora: colors.accent, proxima: colors.info, futura: colors.success, hecha: colors.success };

export function useWhiteboard() {
  const now = useNow();
  useRealtime(["administrations", "treatment_orders", "hospitalizations"]);
  const tick = Math.floor(now.getTime() / 60_000);
  return useQuery({ queryKey: ["whiteboard", tick], queryFn: () => fetchWhiteboard(db()), placeholderData: (prev) => prev });
}

