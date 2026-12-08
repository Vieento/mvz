export const ROUTES = ["IV", "IM", "SC", "PO", "Tópica", "Oftálmica", "Ótica", "Rectal", "Inhalada", "Otra"] as const;
export type Route = (typeof ROUTES)[number];

export const DOSE_UNITS = ["ml", "mg", "tab", "gotas", "UI", "ml/h"] as const;
export type DoseUnit = (typeof DOSE_UNITS)[number];

export type DoseInput = {
  dose: number;
  unit: DoseUnit;
  /** mg por ml del producto. */
  concentrationMgMl?: number | null;
  weightKg?: number | null;
};

/** mg/kg de una dosis. `null` cuando no hay datos suficientes: nunca se inventa un valor. */
export function mgPerKg({ dose, unit, concentrationMgMl, weightKg }: DoseInput): number | null {
  if (!weightKg || weightKg <= 0 || !(dose > 0)) return null;
  let mg: number;
  if (unit === "mg") mg = dose;
  else if (unit === "ml" && concentrationMgMl && concentrationMgMl > 0) mg = dose * concentrationMgMl;
  else return null;
  return round(mg / weightKg, 3);
}

/** Volumen (ml) para una dosis objetivo en mg/kg. */
export function mlForDose(mgKg: number, weightKg: number, concentrationMgMl: number): number | null {
  if (!(mgKg > 0) || !(weightKg > 0) || !(concentrationMgMl > 0)) return null;
  return round((mgKg * weightKg) / concentrationMgMl, 2);
}

/** Tasa de fluidos en ml/kg/día a partir de ml/h. */
export function mlKgDay(mlPerHour: number, weightKg: number): number | null {
  if (!(mlPerHour > 0) || !(weightKg > 0)) return null;
  return round((mlPerHour * 24) / weightKg, 1);
}

export type RangeCheck = "sin_rango" | "en_rango" | "baja" | "alta";

/** Compara contra el rango que la propia clínica capturó en su catálogo. Solo advierte. */
export function checkRange(value: number | null, min?: number | null, max?: number | null): RangeCheck {
  if (value == null || (min == null && max == null)) return "sin_rango";
  if (min != null && value < min) return "baja";
  if (max != null && value > max) return "alta";
  return "en_rango";
}

function round(n: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}
