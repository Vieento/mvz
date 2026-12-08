import { z } from "zod";
import { DOSE_UNITS, ROUTES } from "./dose";
import { FREQUENCIES } from "./schedule";
import { TRIAGE_LEVELS } from "./triage";

export const ROLES = ["admin", "mvz", "tecnico", "recepcion"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administración",
  mvz: "MVZ",
  tecnico: "Técnico / Enfermería",
  recepcion: "Recepción",
};

export const VISIT_STATUSES = ["recepcion", "triage", "consulta", "hospitalizado", "alta", "cancelada"] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];
export const VISIT_STATUS_LABEL: Record<VisitStatus, string> = {
  recepcion: "En recepción",
  triage: "Esperando consulta",
  consulta: "En consulta",
  hospitalizado: "Hospitalizado",
  alta: "Alta",
  cancelada: "Cancelada",
};

export const SPECIES = ["Canino", "Felino", "Ave", "Conejo", "Roedor", "Reptil", "Otro"] as const;
export const SEXES = ["Macho", "Hembra"] as const;

export const MONITORING_PARAMS = {
  fc: { label: "FC", unit: "lpm", min: 0, max: 400 },
  fr: { label: "FR", unit: "rpm", min: 0, max: 200 },
  temp: { label: "T°", unit: "°C", min: 25, max: 45 },
  glicemia: { label: "Glicemia", unit: "mg/dL", min: 0, max: 1000 },
  tllc: { label: "TLLC", unit: "s", min: 0, max: 10 },
  dolor: { label: "Dolor", unit: "/10", min: 0, max: 10 },
  pas: { label: "PAS", unit: "mmHg", min: 0, max: 400 },
  spo2: { label: "SpO₂", unit: "%", min: 0, max: 100 },
} as const;
export type MonitoringParam = keyof typeof MONITORING_PARAMS;
export const MONITORING_PARAM_KEYS = Object.keys(MONITORING_PARAMS) as [MonitoringParam, ...MonitoringParam[]];

const text = (max = 200) => z.string().trim().min(1, "Requerido").max(max);
const optText = (max = 2000) => z.string().trim().max(max).optional().or(z.literal("").transform(() => undefined));
const optNum = (min: number, max: number) => z.coerce.number().min(min).max(max).optional();

export const ownerSchema = z.object({
  full_name: text(),
  phone: z.string().trim().min(7, "Teléfono incompleto").max(20),
  phone_alt: optText(20),
  email: z.string().trim().email("Correo no válido").optional().or(z.literal("").transform(() => undefined)),
  address: optText(300),
  privacy_accepted: z.boolean(),
});
export type OwnerInput = z.infer<typeof ownerSchema>;

export const patientSchema = z.object({
  name: text(80),
  species: z.enum(SPECIES),
  breed: optText(80),
  sex: z.enum(SEXES),
  neutered: z.boolean().default(false),
  birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  color: optText(80),
  microchip: optText(40),
  allergies: optText(500),
});
export type PatientInput = z.infer<typeof patientSchema>;

export const triageSchema = z.object({
  level: z.enum(TRIAGE_LEVELS),
  weight_kg: optNum(0.01, 150),
  fc: optNum(0, 400),
  fr: optNum(0, 200),
  temp: optNum(25, 45),
  mucosas: optText(60),
  tllc: optNum(0, 10),
  dolor: optNum(0, 10),
  notes: optText(),
});
export type TriageInput = z.infer<typeof triageSchema>;

export const soapSchema = z.object({
  subjective: optText(5000),
  objective: optText(5000),
  assessment: optText(5000),
  plan: optText(5000),
  dx_presuntivo: optText(300),
  dx_definitivo: optText(300),
});
export type SoapInput = z.infer<typeof soapSchema>;

export const treatmentOrderSchema = z.object({
  kind: z.enum(["medicamento", "fluido", "procedimiento", "monitoreo"]),
  param: z.enum(MONITORING_PARAM_KEYS).optional(),
  medication_id: z.string().uuid().optional(),
  name: text(120),
  dose: z.coerce.number().positive("Dosis mayor a 0").optional(),
  unit: z.enum(DOSE_UNITS).optional(),
  concentration_mg_ml: z.coerce.number().positive().optional(),
  route: z.enum(ROUTES).optional(),
  frequency: z.enum(FREQUENCIES),
  first_at: z.string().datetime({ offset: true }),
  end_at: z.string().datetime({ offset: true }).optional(),
  notes: optText(500),
});
export type TreatmentOrderInput = z.infer<typeof treatmentOrderSchema>;

export const pinSchema = z.string().regex(/^\d{4}$/, "El PIN son 4 dígitos");
