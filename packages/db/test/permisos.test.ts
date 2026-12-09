/**
 * Pruebas contra Supabase local: permisos por rol, firma con PIN y reglas de la orden terapéutica.
 * Reinicia la base local y carga los datos de demostración antes de correr.
 */
import { execSync } from "node:child_process";
import { beforeAll, describe, expect, it } from "vitest";
import { clinicalDayOf, clinicalDayRange, generateSchedule, type Frequency } from "@mvz/core";
import {
  createDb, createOrder, dischargePatient, fetchDaySheet, fetchWhiteboard, admitPatient, recordAdministration,
  saveSoap, stopOrder, undoAdministration, verifyPin, MvzError, type Db,
} from "../src";
import { localEnv } from "../scripts/env";
import { DEMO, DEMO_PASSWORD, seedDemo } from "../scripts/seed-demo";

let seed: Awaited<ReturnType<typeof seedDemo>>;
let anon: Db, tablet: Db, mvz: Db, recep: Db, admin: Db;
const env = localEnv();

async function login(email: string) {
  const db = createDb(env.url, env.anonKey, { auth: { persistSession: false } });
  const { error } = await db.auth.signInWithPassword({ email, password: DEMO_PASSWORD });
  if (error) throw error;
  return db;
}
const code = (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof MvzError ? e.code : String(e)));
const sigOf = (who: string, pin: string) => ({ staffId: seed.staff[who]!, pin });
const MARIANA = () => sigOf("tec", "3333");
const IVAN = () => sigOf("tec2", "4444");
const LAURA = () => sigOf("mvz", "1111");

beforeAll(async () => {
  execSync("pnpm exec supabase db reset", { cwd: new URL("../../..", import.meta.url), stdio: "ignore" });
  seed = await seedDemo();
  anon = createDb(env.url, env.anonKey, { auth: { persistSession: false } });
  [tablet, mvz, recep, admin] = await Promise.all([login(DEMO.tablet), login(DEMO.mvz), login(DEMO.recepcion), login(DEMO.admin)]);
});

const pendingOf = async (hosp: string, kind?: string) => {
  const { data } = await tablet.from("administrations").select("id, scheduled_at, order_id, treatment_orders!inner(kind)")
    .eq("hospitalization_id", hosp).eq("status", "pendiente").order("scheduled_at");
  return (data ?? []).filter((a) => !kind || a.treatment_orders.kind === kind);
};

describe("acceso", () => {
  it("sin sesión no se ve nada", async () => {
    const { data, error } = await anon.from("patients").select("id");
    expect(error ?? data).toSatisfy((r: unknown) => (Array.isArray(r) ? r.length === 0 : true));
    const r = await anon.rpc("verify_pin", { p_staff: seed.staff.tec!, p_pin: "3333" });
    expect(r.error).not.toBeNull();
  });

  it("el personal lee el expediente pero nunca los PIN", async () => {
    expect((await tablet.from("patients").select("id")).data!.length).toBeGreaterThan(0);
    const pins = await tablet.from("staff_pins" as never).select("*");
    expect((pins.data as unknown[] | null) ?? []).toHaveLength(0);
  });

  it("las tablas clínicas no aceptan escritura directa", async () => {
    const ins = await mvz.from("treatment_orders").insert({
      hospitalization_id: seed.hMia, kind: "medicamento", name: "X", frequency: "SID", first_at: new Date().toISOString(), created_by: seed.staff.mvz!,
    });
    expect(ins.error).not.toBeNull();
    const [a] = await pendingOf(seed.hMia);
    const upd = await mvz.from("administrations").update({ status: "aplicada" }).eq("id", a!.id).select("id");
    expect(upd.data ?? []).toHaveLength(0);
  });

  it("solo administración lee la auditoría y gestiona personal", async () => {
    expect((await mvz.from("audit_log").select("id")).data).toHaveLength(0);
    const log = await admin.from("audit_log").select("table_name, actor_staff").eq("table_name", "administrations").limit(5);
    expect(log.data!.length).toBeGreaterThan(0);
    expect(log.data![0]!.actor_staff).toBe(seed.staff.tec);
    const esc = await recep.from("staff").update({ role: "admin" }).eq("id", seed.staff.recep!).select("id");
    expect(esc.data ?? []).toHaveLength(0);
  });

  it("solo administración ve los accesos, ligados a su persona", async () => {
    const accesos = await admin.rpc("access_log", { p_limit: 50 });
    expect(accesos.error).toBeNull();
    const mio = accesos.data!.find((r) => r.action === "login" && r.email === DEMO.admin);
    expect(mio?.staff_id).toBe(seed.staff.admin);
    for (const db of [mvz, recep, tablet, anon]) expect((await db.rpc("access_log", { p_limit: 5 })).error).not.toBeNull();
  });
});

describe("firma con PIN", () => {
  it("la tablet no puede actuar sin PIN", async () => {
    const [a] = await pendingOf(seed.hMia, "medicamento");
    expect(await code(recordAdministration(tablet, a!.id, { status: "aplicada" }))).toBe("pin_requerido");
  });

  it("solo un MVZ puede indicar tratamientos", async () => {
    const order = { kind: "medicamento" as const, name: "Meloxicam", dose: 0.1, unit: "ml" as const, frequency: "SID" as const, first_at: new Date().toISOString() };
    expect(await code(createOrder(tablet, seed.hMia, order, MARIANA()))).toBe("rol_no_permitido");
    expect(await code(createOrder(recep, seed.hMia, order))).toBe("rol_no_permitido");
    expect(await code(saveSoap(recep, seed.visits.kira.visitId, { subjective: "x" }))).toBe("rol_no_permitido");
    expect(await code(createOrder(tablet, seed.hMia, order, LAURA()))).toBe("ok");
  });

  it("cinco PIN incorrectos bloquean a la persona", async () => {
    const bad = sigOf("recep", "0000");
    for (let i = 0; i < 4; i++) expect(await code(verifyPin(tablet, bad))).toBe("pin_invalido");
    expect(await code(verifyPin(tablet, sigOf("recep", "5555")))).toBe("ok");
    for (let i = 0; i < 5; i++) expect(await code(verifyPin(tablet, bad))).toBe("pin_invalido");
    expect(await code(verifyPin(tablet, sigOf("recep", "5555")))).toBe("pin_bloqueado");
  });
});

describe("orden terapéutica", () => {
  it("las celdas generadas coinciden con el cálculo de la app", async () => {
    const day = clinicalDayOf(new Date());
    const sheet = await fetchDaySheet(tablet, seed.hMia, day);
    const { start, end } = clinicalDayRange(day);
    for (const o of sheet.orders.filter((o) => o.frequency !== "PRN")) {
      const expected = generateSchedule(o.frequency as Frequency, new Date(o.first_at), start, end, o.end_at ? new Date(o.end_at) : null).map((d) => d.getTime());
      const actual = sheet.administrations.filter((a) => a.order_id === o.id && !a.unscheduled).map((a) => new Date(a.scheduled_at).getTime());
      expect(actual, o.name).toEqual(expected);
    }
    const again = await fetchDaySheet(tablet, seed.hMia, day);
    expect(again.administrations.length).toBe(sheet.administrations.length);
  });

  it("registrar, validar y deshacer", async () => {
    const [med] = await pendingOf(seed.hSimon, "medicamento");
    const [mon] = await pendingOf(seed.hSimon, "monitoreo");
    expect(await code(recordAdministration(tablet, med!.id, { status: "aplicada" }, sigOf("tec", "0000")))).toBe("pin_invalido");
    expect(await code(recordAdministration(tablet, med!.id, { status: "omitida" }, MARIANA()))).toBe("motivo_requerido");
    expect(await code(recordAdministration(tablet, mon!.id, { status: "aplicada" }, MARIANA()))).toBe("valor_requerido");
    expect(await code(recordAdministration(tablet, mon!.id, { status: "aplicada", value: 180 }, MARIANA()))).toBe("ok");
    expect(await code(recordAdministration(tablet, med!.id, { status: "aplicada" }, MARIANA()))).toBe("ok");
    expect(await code(recordAdministration(tablet, med!.id, { status: "aplicada" }, IVAN()))).toBe("ya_registrada");

    const row = await tablet.from("administrations").select("status, done_by, done_at").eq("id", med!.id).single();
    expect(row.data).toMatchObject({ status: "aplicada", done_by: seed.staff.tec });

    expect(await code(undoAdministration(tablet, med!.id, IVAN()))).toBe("rol_no_permitido");
    expect(await code(undoAdministration(tablet, med!.id, MARIANA()))).toBe("ok");
    expect(await code(undoAdministration(tablet, mon!.id, LAURA()))).toBe("ok");
  });

  it("no deja palomear una dosis que aún no toca", async () => {
    const future = (await pendingOf(seed.hMia, "medicamento")).find((a) => new Date(a.scheduled_at).getTime() > Date.now() + 2 * 3_600_000);
    expect(future).toBeDefined();
    expect(await code(recordAdministration(tablet, future!.id, { status: "aplicada" }, MARIANA()))).toBe("aun_no_toca");
  });

  it("suspender conserva lo aplicado y quita lo futuro", async () => {
    const { data: orders } = await tablet.from("treatment_orders").select("id").eq("hospitalization_id", seed.hMia).eq("name", "Omeprazol");
    const id = orders![0]!.id;
    expect(await code(stopOrder(tablet, id, "Cambio de plan", MARIANA()))).toBe("rol_no_permitido");
    expect(await code(stopOrder(tablet, id, "Cambio de plan", LAURA()))).toBe("ok");
    const { data: left } = await tablet.from("administrations").select("status, scheduled_at").eq("order_id", id);
    expect(left!.filter((a) => a.status === "pendiente" && new Date(a.scheduled_at) > new Date())).toHaveLength(0);
    await fetchDaySheet(tablet, seed.hMia, clinicalDayOf(new Date(Date.now() + 86_400_000)));
    const { data: after } = await tablet.from("administrations").select("id").eq("order_id", id).gt("scheduled_at", new Date().toISOString());
    expect(after).toHaveLength(0);
  });

  it("el pizarrón resume el estado de cada paciente", async () => {
    const board = await fetchWhiteboard(tablet);
    expect(board.map((b) => b.patient.name).sort()).toEqual(["Mía", "Simón"]);
    for (const b of board) expect(["hecha", "atrasada", "ahora", "proxima", "futura"]).toContain(b.urgency);
  });
});

describe("ingreso y alta", () => {
  it("una jaula no se ocupa dos veces", async () => {
    expect(await code(admitPatient(mvz, seed.visits.kira.visitId, { cage_id: seed.cages[0].id }))).toBe("jaula_ocupada");
  });

  it("el alta cierra la hospitalización y agenda seguimiento", async () => {
    const visit = seed.visits.simon.visitId;
    expect(await code(dischargePatient(tablet, visit, {}, MARIANA()))).toBe("rol_no_permitido");
    const [before] = await pendingOf(seed.hSimon);
    expect(await code(dischargePatient(tablet, visit, { summary: "Desobstruido, orinando solo.", recheck_date: "2026-12-01", followup_call_date: "2026-11-20" }, LAURA()))).toBe("ok");

    const h = await tablet.from("hospitalizations").select("ended_at").eq("id", seed.hSimon).single();
    expect(h.data!.ended_at).not.toBeNull();
    const v = await tablet.from("visits").select("status").eq("id", visit).single();
    expect(v.data!.status).toBe("alta");
    const f = await tablet.from("followups").select("kind").eq("visit_id", visit);
    expect(f.data!.map((x) => x.kind).sort()).toEqual(["llamada", "revision"]);
    expect((await fetchWhiteboard(tablet)).map((b) => b.patient.name)).toEqual(["Mía"]);
    if (before) {
      const still = await tablet.from("administrations").select("id").eq("id", before.id).maybeSingle();
      if (still.data) expect(await code(recordAdministration(tablet, before.id, { status: "aplicada", value: 1 }, MARIANA()))).toBe("hospitalizacion_no_activa");
    }
    expect(await code(dischargePatient(mvz, visit, {}))).toBe("visita_cerrada");
  });
});
