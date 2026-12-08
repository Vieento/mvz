/**
 * Datos de demostración para desarrollo local. Personas y pacientes son ficticios.
 * Uso: pnpm db:reset && pnpm --filter @mvz/db seed
 */
import { createClient } from "@supabase/supabase-js";
import { clinicalDayOf, clinicalDayRange } from "@mvz/core";
import { localEnv } from "./env";

export const DEMO_PASSWORD = "demo-mvz-2026";
export const DEMO = {
  admin: "admin@demo.mvz",
  mvz: "mvz@demo.mvz",
  recepcion: "recepcion@demo.mvz",
  tablet: "tablet@demo.mvz",
};

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

async function must<T = Any>(p: PromiseLike<{ data: Any; error: Any }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message ?? JSON.stringify(error));
  return data as T;
}
async function rpc(db: Any, fn: string, args: Any) {
  const data: Any = await must(db.rpc(fn, args));
  if (!data.ok) throw new Error(`${fn}: ${data.error}`);
  return data;
}

export async function seedDemo() {
  const env = localEnv();
  const admin = createClient(env.url, env.serviceKey, { auth: { persistSession: false } });

  const staffDefs = [
    { key: "admin", email: DEMO.admin, full_name: "Administración Demo", initials: "AD", role: "admin", pin: "9999" },
    { key: "mvz", email: DEMO.mvz, full_name: "MVZ Laura Méndez", initials: "LM", role: "mvz", cedula: "0000001", pin: "1111" },
    { key: "mvz2", email: null, full_name: "MVZ Diego Ramos", initials: "DR", role: "mvz", cedula: "0000002", pin: "2222" },
    { key: "tec", email: null, full_name: "Mariana Soto", initials: "MS", role: "tecnico", pin: "3333" },
    { key: "tec2", email: null, full_name: "Iván Cruz", initials: "IC", role: "tecnico", pin: "4444" },
    { key: "recep", email: DEMO.recepcion, full_name: "Paola Ruiz", initials: "PR", role: "recepcion", pin: "5555" },
    { key: "tablet", email: DEMO.tablet, full_name: "Tablet Hospitalización", initials: "TB", role: "dispositivo", pin: null },
  ] as const;

  const staff: Record<string, string> = {};
  for (const s of staffDefs) {
    let userId: string | null = null;
    if (s.email) {
      const { data, error } = await admin.auth.admin.createUser({ email: s.email, password: DEMO_PASSWORD, email_confirm: true });
      if (error) throw error;
      userId = data.user.id;
    }
    const row: Any = await must(
      admin.from("staff").insert({ user_id: userId, full_name: s.full_name, initials: s.initials, role: s.role, cedula: "cedula" in s ? s.cedula : null }).select("id").single(),
    );
    staff[s.key] = row.id;
  }

  // Los PIN se asignan como lo haría administración desde el backoffice.
  const asAdmin = createClient(env.url, env.anonKey, { auth: { persistSession: false } });
  await must(asAdmin.auth.signInWithPassword({ email: DEMO.admin, password: DEMO_PASSWORD }));
  for (const s of staffDefs) if (s.pin) await rpc(asAdmin, "set_pin", { p_staff: staff[s.key], p_new_pin: s.pin });

  const cages: Any[] = await must(
    admin.from("catalog_cages").insert(
      ["J1", "J2", "J3", "J4", "J5", "J6"].map((name, i) => ({ name, area: i < 4 ? "Hospital general" : "Infecciosos", sort: i })),
    ).select("id,name"),
  );

  const demoNote = "Dato de demostración: verificar concentración contra el frasco antes de usar.";
  await must(admin.from("catalog_medications").insert([
    { name: "Maropitant", concentration_mg_ml: 10, default_unit: "ml", default_route: "IV", notes: demoNote },
    { name: "Metronidazol", concentration_mg_ml: 5, default_unit: "ml", default_route: "IV", notes: demoNote },
    { name: "Omeprazol", concentration_mg_ml: 4, default_unit: "ml", default_route: "IV", notes: demoNote },
    { name: "Buprenorfina", concentration_mg_ml: 0.3, default_unit: "ml", default_route: "IV", notes: demoNote },
    { name: "Meloxicam", concentration_mg_ml: 5, default_unit: "ml", default_route: "SC", notes: demoNote },
    { name: "Solución Hartmann", default_unit: "ml/h", default_route: "IV", notes: demoNote },
  ]));

  await must(admin.from("consent_templates").insert([
    {
      kind: "privacidad", title: "Aviso de privacidad",
      body: "BORRADOR — la clínica debe revisar este texto.\n\nLos datos personales que nos proporciona (nombre, teléfono, correo y domicilio) se usan únicamente para identificarle como responsable de su mascota, contactarle sobre su atención y dar seguimiento a su tratamiento. No se comparten con terceros. Puede solicitar acceso, corrección o eliminación de sus datos en recepción.",
    },
    {
      kind: "hospitalizacion", title: "Consentimiento de hospitalización",
      body: "BORRADOR — la clínica debe revisar este texto.\n\nAutorizo la hospitalización de mi mascota, así como los estudios y tratamientos que el médico responsable considere necesarios. Se me explicó el diagnóstico presuntivo, el plan de tratamiento, los riesgos y el costo estimado. Entiendo que seré informado de cambios importantes en su estado.",
    },
  ]));

  const mvz = createClient(env.url, env.anonKey, { auth: { persistSession: false } });
  await must(mvz.auth.signInWithPassword({ email: DEMO.mvz, password: DEMO_PASSWORD }));

  async function newPatient(owner: Any, patient: Any, reason: string) {
    const o: Any = await must(mvz.from("owners").insert({ ...owner, privacy_accepted_at: new Date().toISOString() }).select("id").single());
    const p: Any = await must(mvz.from("patients").insert({ ...patient, owner_id: o.id }).select("id").single());
    const v: Any = await must(mvz.from("visits").insert({ patient_id: p.id, reason, created_by: staff.recep }).select("id").single());
    return { ownerId: o.id as string, patientId: p.id as string, visitId: v.id as string };
  }

  const today = clinicalDayOf(new Date());
  const dayStart = clinicalDayRange(today).start;
  const at = (h: number) => new Date(dayStart.getTime() + h * 3_600_000).toISOString();

  // Hospitalizada con orden terapéutica completa (como la hoja de papel).
  const mia = await newPatient(
    { full_name: "Carmen Ortega", phone: "5550000001" },
    { name: "Mía", species: "Canino", breed: "Yorkshire terrier", sex: "Hembra", neutered: true, birth_date: "2015-04-10" },
    "Vómito y dolor abdominal desde ayer",
  );
  await must(mvz.from("triage").insert({ visit_id: mia.visitId, level: "naranja", weight_kg: 3.1, fc: 148, fr: 32, temp: 39.4, mucosas: "Rosa pálido", tllc: 2, dolor: 6, staff_id: staff.tec }));
  await rpc(mvz, "save_soap", { p_visit: mia.visitId, p_data: { subjective: "Vómito x4 en 24 h, anorexia.", objective: "Dolor a la palpación abdominal craneal. Deshidratación 6%.", assessment: "Sospecha de pancreatitis.", plan: "Hospitalizar, fluidoterapia, analgesia, antiemético.", dx_presuntivo: "Pancreatitis" } });
  const hMia = (await rpc(mvz, "admit_patient", { p_visit: mia.visitId, p_data: { cage_id: cages[0].id, dx_presuntivo: "Pancreatitis", weight_kg: 3.1, observations: "Ayuno 12 h. Avisar si vomita." } })).id;
  const ordersMia = [
    { kind: "fluido", name: "Solución Hartmann", dose: 15, unit: "ml/h", route: "IV", frequency: "continua", first_at: at(0) },
    { kind: "medicamento", name: "Maropitant", dose: 0.3, unit: "ml", concentration_mg_ml: 10, route: "IV", frequency: "SID", first_at: at(0) },
    { kind: "medicamento", name: "Omeprazol", dose: 0.8, unit: "ml", concentration_mg_ml: 4, route: "IV", frequency: "BID", first_at: at(0) },
    { kind: "medicamento", name: "Buprenorfina", dose: 0.2, unit: "ml", concentration_mg_ml: 0.3, route: "IV", frequency: "TID", first_at: at(0) },
    { kind: "monitoreo", name: "FC", param: "fc", frequency: "c/4h", first_at: at(0) },
    { kind: "monitoreo", name: "T°", param: "temp", frequency: "c/4h", first_at: at(0) },
    { kind: "monitoreo", name: "Glicemia", param: "glicemia", frequency: "c/8h", first_at: at(0) },
  ];
  for (const o of ordersMia) await rpc(mvz, "create_order", { p_hospitalization: hMia, p_data: o });

  // Lo ya aplicado hasta hace una hora, firmado por la técnica.
  const tablet = createClient(env.url, env.anonKey, { auth: { persistSession: false } });
  await must(tablet.auth.signInWithPassword({ email: DEMO.tablet, password: DEMO_PASSWORD }));
  const due: Any[] = await must(
    tablet.from("administrations").select("id, scheduled_at, treatment_orders(kind, param)")
      .eq("hospitalization_id", hMia).lt("scheduled_at", new Date(Date.now() - 3_600_000).toISOString()).order("scheduled_at"),
  );
  const sample: Record<string, number> = { fc: 140, temp: 39.1, glicemia: 92 };
  for (const a of due) {
    const o = a.treatment_orders;
    await rpc(tablet, "record_administration", {
      p_administration: a.id, p_status: "aplicada", p_value: o.kind === "monitoreo" ? sample[o.param] ?? 1 : null,
      p_staff: staff.tec, p_pin: "3333",
    });
  }
  const supplies: Any[] = await must(tablet.from("catalog_supplies").select("id,name"));
  const sup = (n: string) => supplies.find((s) => s.name === n).id;
  await must(tablet.from("supplies_used").insert([
    { hospitalization_id: hMia, day: today, supply_id: sup("Catéter"), quantity: 1, updated_by: staff.tec },
    { hospitalization_id: hMia, day: today, supply_id: sup("Venoclisis"), quantity: 1, updated_by: staff.tec },
    { hospitalization_id: hMia, day: today, supply_id: sup("Jeringa 1 ml"), quantity: 3, updated_by: staff.tec },
  ]));

  // Segundo hospitalizado.
  const simon = await newPatient(
    { full_name: "Jorge Salinas", phone: "5550000002", email: "jorge@example.com" },
    { name: "Simón", species: "Felino", breed: "Doméstico pelo corto", sex: "Macho", neutered: true, birth_date: "2020-09-01" },
    "No orina desde anoche",
  );
  await must(mvz.from("triage").insert({ visit_id: simon.visitId, level: "rojo", weight_kg: 5.4, fc: 200, temp: 38.0, dolor: 8, staff_id: staff.tec2 }));
  const hSimon = (await rpc(mvz, "admit_patient", { p_visit: simon.visitId, p_data: { cage_id: cages[1].id, dx_presuntivo: "Obstrucción uretral", weight_kg: 5.4 } })).id;
  for (const o of [
    { kind: "fluido", name: "Solución Hartmann", dose: 20, unit: "ml/h", route: "IV", frequency: "continua", first_at: at(2) },
    { kind: "medicamento", name: "Buprenorfina", dose: 0.35, unit: "ml", concentration_mg_ml: 0.3, route: "IV", frequency: "TID", first_at: at(2) },
    { kind: "procedimiento", name: "Vaciar y medir orina (sonda)", frequency: "c/4h", first_at: at(2) },
    { kind: "monitoreo", name: "FC", param: "fc", frequency: "c/4h", first_at: at(2) },
  ]) await rpc(mvz, "create_order", { p_hospitalization: hSimon, p_data: o });

  // En sala de espera.
  const kira = await newPatient(
    { full_name: "Ana Paredes", phone: "5550000003" },
    { name: "Kira", species: "Canino", breed: "Mestizo", sex: "Hembra", birth_date: "2022-01-15" },
    "Cojera miembro posterior derecho",
  );
  await must(mvz.from("triage").insert({ visit_id: kira.visitId, level: "amarillo", weight_kg: 18.2, fc: 110, temp: 38.6, dolor: 4, staff_id: staff.tec }));
  await newPatient(
    { full_name: "Luis Herrera", phone: "5550000004" },
    { name: "Coco", species: "Ave", breed: "Ninfa", sex: "Macho" },
    "Revisión general",
  );

  // Un seguimiento pendiente para hoy.
  await must(mvz.from("followups").insert({ patient_id: kira.patientId, kind: "llamada", due_date: today, reason: "Preguntar cómo sigue de la cojera" }));

  return { staff, cages, hMia, hSimon, visits: { mia, simon, kira } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  seedDemo().then(
    () => {
      console.log("Datos de demostración listos.");
      console.log(`Cuentas (contraseña ${DEMO_PASSWORD}): ${Object.values(DEMO).join(", ")}`);
      console.log("PIN: Laura 1111 · Diego 2222 · Mariana 3333 · Iván 4444 · Paola 5555 · Admin 9999");
    },
    (e) => { console.error(e); process.exit(1); },
  );
}
