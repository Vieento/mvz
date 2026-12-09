import {
  type AdministrationStatus, type TaskUrgency, clinicalDayRange, compareQueue, taskUrgency, worstUrgency,
  type OwnerInput, type PatientInput, type SoapInput, type TriageInput, type TreatmentOrderInput,
} from "@mvz/core";
import { call, q, qMaybe, sig, type Db, type Enums, type Signature } from "./client";

const HOUR = 3_600_000;

// ───────────────────────── Personal ─────────────────────────
export async function fetchMe(db: Db) {
  const { data } = await db.auth.getUser();
  if (!data.user) return null;
  return qMaybe(db.from("staff").select("*").eq("user_id", data.user.id).eq("active", true).maybeSingle());
}

export function listStaff(db: Db, opts: { includeInactive?: boolean } = {}) {
  let query = db.from("staff").select("*").order("full_name");
  if (!opts.includeInactive) query = query.eq("active", true);
  return q(query);
}

/** Inicios y cierres de sesión registrados por el servidor de Auth. Solo administración. */
export const listAccessLog = (db: Db, limit = 200) => q(db.rpc("access_log", { p_limit: limit }));

export const verifyPin = (db: Db, s: Signature) => call(db.rpc("verify_pin", { p_staff: s.staffId, p_pin: s.pin }));
export const setPin = (db: Db, staffId: string, pin: string) => call(db.rpc("set_pin", { p_staff: staffId, p_new_pin: pin }));

// ───────────────────────── Tutores y pacientes ─────────────────────────
const PATIENT_WITH_OWNER = "*, owner:owners(*)" as const;

/** Busca por nombre de paciente, nombre de tutor o teléfono. */
export async function searchPatients(db: Db, term: string) {
  const t = term.trim().replace(/[%,()]/g, " ");
  if (t.length < 2) return [];
  const like = `%${t}%`;
  const [byPatient, owners] = await Promise.all([
    q(db.from("patients").select(PATIENT_WITH_OWNER).ilike("name", like).limit(20)),
    q(db.from("owners").select("id").or(`full_name.ilike.${like},phone.ilike.${like}`).limit(20)),
  ]);
  const ownerIds = owners.map((o) => o.id);
  const byOwner = ownerIds.length
    ? await q(db.from("patients").select(PATIENT_WITH_OWNER).in("owner_id", ownerIds).limit(40))
    : [];
  const seen = new Set<string>();
  return [...byPatient, ...byOwner].filter((p) => !seen.has(p.id) && seen.add(p.id));
}

export function searchOwners(db: Db, term: string) {
  const t = term.trim().replace(/[%,()]/g, " ");
  const like = `%${t}%`;
  return q(db.from("owners").select("*, patients(id, name, species, deceased)").or(`full_name.ilike.${like},phone.ilike.${like}`).order("full_name").limit(30));
}

export function createOwner(db: Db, input: OwnerInput) {
  const { privacy_accepted, ...rest } = input;
  return q(db.from("owners").insert({ ...rest, privacy_accepted_at: privacy_accepted ? new Date().toISOString() : null }).select("*").single());
}
export const updateOwner = (db: Db, id: string, input: Partial<Omit<OwnerInput, "privacy_accepted">>) =>
  q(db.from("owners").update(input).eq("id", id).select("*").single());

export const createPatient = (db: Db, ownerId: string, input: PatientInput) =>
  q(db.from("patients").insert({ ...input, owner_id: ownerId }).select("*").single());
export const updatePatient = (db: Db, id: string, input: Partial<PatientInput>) =>
  q(db.from("patients").update(input).eq("id", id).select("*").single());

export function fetchPatient(db: Db, id: string) {
  return q(db.from("patients").select(PATIENT_WITH_OWNER).eq("id", id).single());
}

/** Historial completo de un paciente para la línea de tiempo del expediente. */
export function fetchPatientHistory(db: Db, patientId: string) {
  return q(
    db.from("visits").select(`
        *, mvz:staff!visits_attending_mvz_fkey(full_name),
        triage(*), soap_notes(*, author:staff(full_name)),
        hospitalizations(id, dx_presuntivo, admitted_at, ended_at, weight_kg),
        discharges(*), consents(id, kind, title, signer_name, signed_at)
      `).eq("patient_id", patientId).order("arrived_at", { ascending: false }),
  );
}

// ───────────────────────── Recepción y cola ─────────────────────────
export function createVisit(db: Db, patientId: string, reason: string, staffId?: string | null) {
  return q(db.from("visits").insert({ patient_id: patientId, reason: reason.trim(), created_by: staffId ?? null }).select("*").single());
}

const VISIT_CARD = `*, patient:patients(id, name, species, breed, sex, allergies, birth_date, owner:owners(id, full_name, phone)),
  mvz:staff!visits_attending_mvz_fkey(id, full_name, initials)` as const;

/** Sala de espera y consultas en curso, ordenadas por urgencia y llegada. */
export async function fetchQueue(db: Db) {
  const rows = await q(db.from("visits").select(VISIT_CARD).in("status", ["recepcion", "triage", "consulta"]));
  return rows.sort((a, b) =>
    compareQueue(
      { level: a.triage_level, arrivedAt: new Date(a.arrived_at) },
      { level: b.triage_level, arrivedAt: new Date(b.arrived_at) },
    ),
  );
}

export function fetchVisit(db: Db, id: string) {
  return q(
    db.from("visits").select(`${VISIT_CARD}, triage(*), soap_notes(*, author:staff(full_name, initials)),
      hospitalizations(id, ended_at), discharges(*), consents(id, kind, title, signer_name, signed_at)`).eq("id", id).single(),
  );
}

export const saveTriage = (db: Db, visitId: string, input: TriageInput, staffId?: string | null) =>
  q(db.from("triage").insert({ ...input, visit_id: visitId, staff_id: staffId ?? null }).select("*").single());

export const startConsult = (db: Db, visitId: string, mvzId?: string | null) =>
  q(db.from("visits").update({ status: "consulta", consult_at: new Date().toISOString(), ...(mvzId ? { attending_mvz: mvzId } : {}) })
    .eq("id", visitId).in("status", ["recepcion", "triage"]).select("id"));

export const cancelVisit = (db: Db, visitId: string) =>
  q(db.from("visits").update({ status: "cancelada", closed_at: new Date().toISOString() }).eq("id", visitId).in("status", ["recepcion", "triage"]).select("id"));

export const saveSoap = (db: Db, visitId: string, data: SoapInput, s?: Signature | null) =>
  call(db.rpc("save_soap", { p_visit: visitId, p_data: data, ...sig(s) }));

// ───────────────────────── Consentimientos ─────────────────────────
export const listConsentTemplates = (db: Db) => q(db.from("consent_templates").select("*").eq("active", true).order("title"));

/** Sube la firma (PNG o trazo SVG) al almacenamiento privado y guarda el consentimiento con copia del texto firmado. */
export async function saveConsent(
  db: Db,
  input: { visitId?: string | null; ownerId: string; patientId?: string | null; kind: Enums<"consent_kind">; title: string; body: string; signerName: string; staffId?: string | null; signature?: { data: ArrayBuffer | Blob | string; type: "image/png" | "image/svg+xml" } | null },
) {
  let signature_path: string | null = null;
  if (input.signature) {
    const ext = input.signature.type === "image/png" ? "png" : "svg";
    signature_path = `${input.ownerId}/${Date.now()}-${input.kind}.${ext}`;
    const { error } = await db.storage.from("firmas").upload(signature_path, input.signature.data, { contentType: input.signature.type });
    if (error) throw new Error(error.message);
  }
  return q(
    db.from("consents").insert({
      visit_id: input.visitId ?? null, owner_id: input.ownerId, patient_id: input.patientId ?? null, kind: input.kind,
      title: input.title, body: input.body, signer_name: input.signerName, staff_id: input.staffId ?? null, signature_path,
    }).select("*").single(),
  );
}

export async function signatureUrl(db: Db, path: string) {
  const { data, error } = await db.storage.from("firmas").createSignedUrl(path, 300);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

// ───────────────────────── Hospitalización ─────────────────────────
export type AdmitInput = { cage_id?: string | null; dx_presuntivo?: string; observations?: string; weight_kg?: number | null };

export const admitPatient = (db: Db, visitId: string, data: AdmitInput, s?: Signature | null) =>
  call(db.rpc("admit_patient", { p_visit: visitId, p_data: data, ...sig(s) }));

export const updateHospitalization = (db: Db, id: string, data: AdmitInput, s?: Signature | null) =>
  call(db.rpc("update_hospitalization", { p_hospitalization: id, p_data: data, ...sig(s) }));

export const createOrder = (db: Db, hospitalizationId: string, data: TreatmentOrderInput, s?: Signature | null) =>
  call(db.rpc("create_order", { p_hospitalization: hospitalizationId, p_data: data, ...sig(s) }));

export const stopOrder = (db: Db, orderId: string, reason: string, s?: Signature | null) =>
  call(db.rpc("stop_order", { p_order: orderId, p_reason: reason, ...sig(s) }));

export const recordAdministration = (
  db: Db, administrationId: string,
  data: { status: Exclude<AdministrationStatus, "pendiente">; value?: number | null; note?: string | null },
  s?: Signature | null,
) =>
  call(db.rpc("record_administration", {
    p_administration: administrationId, p_status: data.status,
    ...(data.value != null ? { p_value: data.value } : {}), ...(data.note ? { p_note: data.note } : {}), ...sig(s),
  }));

export const recordUnscheduled = (db: Db, orderId: string, data: { value?: number | null; note?: string | null }, s?: Signature | null) =>
  call(db.rpc("record_unscheduled", {
    p_order: orderId, ...(data.value != null ? { p_value: data.value } : {}), ...(data.note ? { p_note: data.note } : {}), ...sig(s),
  }));

export const undoAdministration = (db: Db, administrationId: string, s?: Signature | null) =>
  call(db.rpc("undo_administration", { p_administration: administrationId, ...sig(s) }));

const HOSP_CARD = `id, visit_id, dx_presuntivo, observations, weight_kg, admitted_at, ended_at,
  patient:patients(id, name, species, breed, sex, neutered, birth_date, allergies, owner:owners(id, full_name, phone)),
  cage:catalog_cages(id, name, area), mvz:staff(id, full_name, initials)` as const;

const TASK = `id, order_id, hospitalization_id, scheduled_at, status,
  order:treatment_orders(id, kind, name, dose, unit, route, frequency, param, concentration_mg_ml)` as const;

/**
 * Pizarrón: hospitalizados activos con sus tareas pendientes (atrasadas y de las próximas horas)
 * y el estado de cada paciente según su tarea más urgente.
 */
export async function fetchWhiteboard(db: Db, now = new Date(), aheadHours = 4) {
  // Asegura que existan las celdas de hoy y mañana para todos los hospitalizados.
  await call(db.rpc("ensure_administrations", {
    p_hospitalization: null as unknown as string,
    p_from: new Date(now.getTime() - 2 * HOUR).toISOString(),
    p_to: new Date(now.getTime() + 26 * HOUR).toISOString(),
  }));
  const hosps = await q(db.from("hospitalizations").select(HOSP_CARD).is("ended_at", null).order("admitted_at"));
  const ids = hosps.map((h) => h.id);
  const tasks = ids.length
    ? await q(
        db.from("administrations").select(TASK).in("hospitalization_id", ids).eq("status", "pendiente")
          .lte("scheduled_at", new Date(now.getTime() + aheadHours * HOUR).toISOString()).order("scheduled_at"),
      )
    : [];
  return hosps.map((h) => {
    const mine = tasks
      .filter((t) => t.hospitalization_id === h.id)
      .map((t) => ({ ...t, urgency: taskUrgency("pendiente", new Date(t.scheduled_at), now) }));
    return { ...h, tasks: mine, urgency: worstUrgency(mine.map((t) => t.urgency)) as TaskUrgency };
  });
}
export type WhiteboardRow = Awaited<ReturnType<typeof fetchWhiteboard>>[number];
export type WhiteboardTask = WhiteboardRow["tasks"][number];

/** La hoja de un día clínico (08:00 → 08:00): encabezado, indicaciones, celdas y material. */
export async function fetchDaySheet(db: Db, hospitalizationId: string, day: string) {
  const { start, end } = clinicalDayRange(day);
  const hosp = await q(db.from("hospitalizations").select(HOSP_CARD).eq("id", hospitalizationId).single());
  if (!hosp.ended_at) {
    await call(db.rpc("ensure_administrations", { p_hospitalization: hospitalizationId, p_from: start.toISOString(), p_to: end.toISOString() }));
  }
  const [orders, administrations, supplies, catalog] = await Promise.all([
    q(db.from("treatment_orders").select(`*, author:staff!treatment_orders_created_by_fkey(full_name, initials)`)
      .eq("hospitalization_id", hospitalizationId).lt("first_at", end.toISOString()).order("created_at")),
    q(db.from("administrations").select(`*, by:staff(full_name, initials)`).eq("hospitalization_id", hospitalizationId)
      .gte("scheduled_at", start.toISOString()).lt("scheduled_at", end.toISOString()).order("scheduled_at")),
    q(db.from("supplies_used").select("*").eq("hospitalization_id", hospitalizationId).eq("day", day)),
    q(db.from("catalog_supplies").select("*").eq("active", true).order("sort")),
  ]);
  // Una indicación aparece en la hoja si estuvo vigente ese día o tiene registros en él.
  const withCells = new Set(administrations.map((a) => a.order_id));
  const visible = orders.filter((o) => withCells.has(o.id) || !o.end_at || new Date(o.end_at) > start);
  return { hosp, day, start, end, orders: visible, administrations, supplies, catalog };
}
export type DaySheet = Awaited<ReturnType<typeof fetchDaySheet>>;
export type SheetOrder = DaySheet["orders"][number];
export type SheetAdministration = DaySheet["administrations"][number];

export function setSupply(db: Db, hospitalizationId: string, day: string, supplyId: string, quantity: number, staffId?: string | null) {
  return q(
    db.from("supplies_used").upsert(
      { hospitalization_id: hospitalizationId, day, supply_id: supplyId, quantity: Math.max(0, quantity), updated_by: staffId ?? null, updated_at: new Date().toISOString() },
      { onConflict: "hospitalization_id,day,supply_id" },
    ).select("*").single(),
  );
}

export const listCages = (db: Db) => q(db.from("catalog_cages").select("*, hospitalizations(id, ended_at)").eq("active", true).order("sort"));
export const listMedications = (db: Db) => q(db.from("catalog_medications").select("*").eq("active", true).order("name"));

// ───────────────────────── Alta y seguimiento ─────────────────────────
export type DischargeInput = {
  outcome?: Enums<"discharge_outcome">; summary?: string; home_instructions?: string; medications?: string;
  recheck_date?: string | null; followup_call_date?: string | null;
};

export const dischargePatient = (db: Db, visitId: string, data: DischargeInput, s?: Signature | null) =>
  call(db.rpc("discharge_patient", { p_visit: visitId, p_data: data, ...sig(s) }));

export function listFollowups(db: Db, opts: { status?: Enums<"followup_status">; until?: string } = {}) {
  let query = db.from("followups").select("*, patient:patients(id, name, species, owner:owners(full_name, phone)), by:staff(full_name)").order("due_date");
  if (opts.status) query = query.eq("status", opts.status);
  if (opts.until) query = query.lte("due_date", opts.until);
  return q(query.limit(200));
}

export const resolveFollowup = (db: Db, id: string, status: Enums<"followup_status">, note: string, staffId?: string | null) =>
  q(db.from("followups").update({ status, result_note: note.trim() || null, done_by: staffId ?? null, done_at: new Date().toISOString() }).eq("id", id).select("id"));

export const createFollowup = (db: Db, input: { patient_id: string; visit_id?: string | null; kind: "llamada" | "revision"; due_date: string; reason?: string }) =>
  q(db.from("followups").insert(input).select("*").single());

export const acceptPrivacy = (db: Db, ownerId: string) =>
  q(db.from("owners").update({ privacy_accepted_at: new Date().toISOString() }).eq("id", ownerId).select("id"));
