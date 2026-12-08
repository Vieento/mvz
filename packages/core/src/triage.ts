export const TRIAGE_LEVELS = ["rojo", "naranja", "amarillo", "verde"] as const;
export type TriageLevel = (typeof TRIAGE_LEVELS)[number];

export const TRIAGE_INFO: Record<TriageLevel, { label: string; description: string; targetMinutes: number }> = {
  rojo: { label: "Rojo · Inmediato", description: "Riesgo de vida: paro, dificultad respiratoria grave, convulsión activa, hemorragia profusa.", targetMinutes: 0 },
  naranja: { label: "Naranja · Muy urgente", description: "Grave pero estable por minutos: trauma, obstrucción urinaria, distensión abdominal, intoxicación.", targetMinutes: 15 },
  amarillo: { label: "Amarillo · Urgente", description: "Requiere atención pronto: vómito o diarrea persistentes, dolor moderado, heridas.", targetMinutes: 60 },
  verde: { label: "Verde · No urgente", description: "Estable: revisión, vacunas, problemas crónicos sin cambios.", targetMinutes: 120 },
};

const RANK: Record<TriageLevel, number> = { rojo: 0, naranja: 1, amarillo: 2, verde: 3 };

export type QueueItem = { level: TriageLevel | null; arrivedAt: Date };

/** Cola de espera: primero por urgencia, luego por llegada. Quien aún no tiene triage se ubica entre amarillo y verde para que no quede olvidado. */
export function compareQueue(a: QueueItem, b: QueueItem): number {
  const ra = a.level ? RANK[a.level] : 2.5;
  const rb = b.level ? RANK[b.level] : 2.5;
  return ra - rb || a.arrivedAt.getTime() - b.arrivedAt.getTime();
}

export function waitExceeded(item: QueueItem, now: Date): boolean {
  if (!item.level) return false;
  return (now.getTime() - item.arrivedAt.getTime()) / 60_000 > TRIAGE_INFO[item.level].targetMinutes;
}
