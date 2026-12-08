import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import {
  DOSE_UNITS, FREQUENCIES, GRID_SLOTS, HOUR_MS, MONITORING_PARAMS, ROUTES, SLOT_HOURS, addDays, age, checkRange, clinicalDayOf,
  fmtDateTime, fmtDay, fmtTime, generateSchedule, mgPerKg, nextSlotStart, sexText, slotLabel, taskUrgency,
  type DoseUnit, type Frequency, type MonitoringParam, type Route,
} from "@mvz/core";
import { urgencyColors } from "@mvz/ui-tokens";
import {
  createOrder, fetchDaySheet, listCages, listMedications, setSupply, stopOrder, updateHospitalization,
  type DaySheet, type SheetAdministration, type SheetOrder, type Tables,
} from "@mvz/db";
import { db } from "@/lib/db";
import { useAction, useNow, useRealtime } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { Detail } from "@/ui/frame";
import { Badge, Btn, Card, Choice, ErrorNote, Field, Loading, Row, Sheet, Txt, colors, fontSize, radius, spacing } from "@/ui/kit";
import { RecordSheet, orderDetail } from "@/ui/record";

const LEFT = 300;
const COL = 76;
const ROW = 76;
const KINDS = [
  { value: "medicamento", label: "Medicamento" }, { value: "fluido", label: "Fluidos" },
  { value: "procedimiento", label: "Cuidado" }, { value: "monitoreo", label: "Monitoreo" },
] as const;
type Kind = (typeof KINDS)[number]["value"];
const SHORT_FREQ: Record<Frequency, string> = { SID: "SID", BID: "BID", TID: "TID", QID: "QID", "c/2h": "c/2 h", "c/4h": "c/4 h", "c/6h": "c/6 h", "c/8h": "c/8 h", "c/12h": "c/12 h", "c/24h": "c/24 h", continua: "Continua", dosis_unica: "Dosis única", PRN: "PRN" };

export default function SheetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useNow();
  const today = clinicalDayOf(now);
  const [day, setDay] = useState(today);
  useRealtime(["administrations", "treatment_orders", "hospitalizations", "supplies_used"]);
  const sheet = useQuery({ queryKey: ["sheet", id, day], queryFn: () => fetchDaySheet(db(), id, day), placeholderData: (prev) => prev });
  const meds = useQuery({ queryKey: ["medications"], queryFn: () => listMedications(db()), staleTime: 300_000 });

  const [cell, setCell] = useState<{ order: SheetOrder; adm: SheetAdministration | null } | null>(null);
  const [rowMenu, setRowMenu] = useState<SheetOrder | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);

  if (sheet.isPending) return <Detail title="Orden terapéutica"><Loading label="Cargando hoja…" /></Detail>;
  if (sheet.isError) return <Detail title="Orden terapéutica"><ErrorNote>No se pudo cargar la hoja. Revisa el WiFi.</ErrorNote></Detail>;

  const s = sheet.data;
  const { hosp } = s;
  const p = hosp.patient;
  const active = !hosp.ended_at;
  const admittedDay = clinicalDayOf(new Date(hosp.admitted_at));
  const lastDay = hosp.ended_at ? clinicalDayOf(new Date(hosp.ended_at)) : addDays(today, 1);
  const currentSlot = day === today ? Math.floor((now.getTime() - s.start.getTime()) / (SLOT_HOURS * HOUR_MS)) : -1;
  const slotOf = (a: SheetAdministration) => Math.floor((new Date(a.scheduled_at).getTime() - s.start.getTime()) / (SLOT_HOURS * HOUR_MS));
  const treatments = s.orders.filter((o) => o.kind !== "monitoreo");
  const monitoring = s.orders.filter((o) => o.kind === "monitoreo");
  const rows: (SheetOrder | "sep")[] = [...treatments, "sep", ...monitoring];

  return (
    <Detail
      title={`${p.name} · ${hosp.cage?.name ?? "sin jaula"}`}
      actions={
        <Row>
          <Btn label="Visita y alta" variant="secondary" small onPress={() => router.push({ pathname: "/visita/[id]", params: { id: hosp.visit_id } })} />
          {active ? <Btn label="+ Indicación" small onPress={() => setAdding(true)} /> : null}
        </Row>
      }
    >
      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Txt size="lg" bold>{[p.species, p.breed, sexText(p), age(p.birth_date)].filter(Boolean).join(" · ")}</Txt>
            <Txt muted>Tutor: {p.owner.full_name} · {p.owner.phone}</Txt>
          </View>
          {active ? <Btn label="Peso y datos" variant="secondary" small onPress={() => setEditing(true)} /> : <Badge label={`Egresó ${fmtDateTime(hosp.ended_at!)}`} />}
        </View>
        {p.allergies ? <Txt bold color={colors.danger}>⚠ Alergias: {p.allergies}</Txt> : null}
        <Row style={{ gap: spacing.xl }}>
          <Info label="Dx presuntivo" value={hosp.dx_presuntivo} />
          <Info label="Peso" value={hosp.weight_kg ? `${hosp.weight_kg} kg` : "Sin registrar"} warn={!hosp.weight_kg} />
          <Info label="MVZ responsable" value={hosp.mvz.full_name} />
          <Info label="Ingreso" value={fmtDateTime(hosp.admitted_at)} />
        </Row>
        {hosp.observations ? (
          <View style={{ backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: spacing.md }}>
            <Txt><Txt bold>Observaciones: </Txt>{hosp.observations}</Txt>
          </View>
        ) : null}
      </Card>

      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Btn label="←" variant="secondary" small accessibilityLabel="Día anterior" disabled={day <= admittedDay} onPress={() => setDay(addDays(day, -1))} />
        <Txt size="lg" bold style={{ minWidth: 260, textAlign: "center" }}>{fmtDay(day)}{day === today ? " · hoy" : ""}</Txt>
        <Btn label="→" variant="secondary" small accessibilityLabel="Día siguiente" disabled={day >= lastDay} onPress={() => setDay(addDays(day, 1))} />
        {day !== today && active ? <Btn label="Ir a hoy" variant="ghost" small onPress={() => setDay(today)} /> : null}
      </View>

      <View style={{ flexDirection: "row", backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden" }}>
        {/* Columna fija con las indicaciones */}
        <View style={{ width: LEFT, borderRightWidth: 1, borderRightColor: colors.border }}>
          <View style={{ height: 48, justifyContent: "center", paddingHorizontal: spacing.md, backgroundColor: colors.surfaceAlt }}>
            <Txt size="sm" bold muted>INDICACIONES</Txt>
          </View>
          {rows.map((o, i) =>
            o === "sep" ? (
              <View key="sep" style={{ height: 36, justifyContent: "center", paddingHorizontal: spacing.md, backgroundColor: colors.surfaceAlt }}>
                <Txt size="sm" bold muted>MONITOREO</Txt>
              </View>
            ) : (
              <Pressable
                key={o.id}
                accessibilityRole="button"
                accessibilityLabel={`${o.name}, opciones`}
                onPress={() => setRowMenu(o)}
                style={{ height: ROW, justifyContent: "center", paddingHorizontal: spacing.md, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, opacity: o.status === "activa" ? 1 : 0.55 }}
              >
                <Txt bold numberOfLines={1} style={o.status !== "activa" ? { textDecorationLine: "line-through" } : undefined}>{o.name}</Txt>
                <Txt size="sm" muted numberOfLines={1}>{o.status === "activa" ? orderDetail(o, hosp.weight_kg) : o.status === "suspendida" ? `Suspendida${o.stop_reason ? ` · ${o.stop_reason}` : ""}` : "Terminada"}</Txt>
              </Pressable>
            ),
          )}
          {!treatments.length && !monitoring.length ? <View style={{ padding: spacing.md }}><Txt muted>Sin indicaciones este día.</Txt></View> : null}
        </View>

        {/* Cuadrícula horaria desplazable */}
        <ScrollView horizontal contentOffset={{ x: Math.max(0, (currentSlot - 2) * COL), y: 0 }}>
          <View>
            <View style={{ flexDirection: "row", height: 48, backgroundColor: colors.surfaceAlt }}>
              {GRID_SLOTS.map((h, slot) => (
                <View key={h} style={{ width: COL, alignItems: "center", justifyContent: "center", backgroundColor: slot === currentSlot ? colors.brand : "transparent" }}>
                  <Text style={{ fontSize: fontSize.lg, fontWeight: "700", color: slot === currentSlot ? colors.onBrand : colors.textMuted }}>{slotLabel(h)}</Text>
                </View>
              ))}
            </View>
            {rows.map((o, i) =>
              o === "sep" ? (
                <View key="sep" style={{ height: 36, backgroundColor: colors.surfaceAlt }} />
              ) : (
                <View key={o.id} style={{ flexDirection: "row", height: ROW, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                  {GRID_SLOTS.map((_, slot) => {
                    const items = s.administrations.filter((a) => a.order_id === o.id && slotOf(a) === slot);
                    return (
                      <View key={slot} style={{ width: COL, padding: 5, flexDirection: "row", gap: 3, borderRightWidth: 1, borderRightColor: colors.border, backgroundColor: slot === currentSlot ? colors.brandSoft : "transparent" }}>
                        {items.map((a) => <Cell key={a.id} adm={a} order={o} now={now} onPress={() => setCell({ order: o, adm: a })} />)}
                      </View>
                    );
                  })}
                </View>
              ),
            )}
          </View>
        </ScrollView>
      </View>

      <Supplies sheet={s} canEdit={active} />

      {cell ? <RecordSheet patient={p.name} order={cell.order} adm={cell.adm} weight={hosp.weight_kg} canRecord={active} onClose={() => setCell(null)} /> : null}
      {rowMenu ? <RowMenu order={rowMenu} weight={hosp.weight_kg} patient={p.name} active={active} onExtra={() => { setCell({ order: rowMenu, adm: null }); setRowMenu(null); }} onClose={() => setRowMenu(null)} /> : null}
      {adding ? <OrderSheet sheet={s} meds={meds.data ?? []} onClose={() => setAdding(false)} /> : null}
      {editing ? <HeaderSheet sheet={s} onClose={() => setEditing(false)} /> : null}
    </Detail>
  );
}

function Info({ label, value, warn }: { label: string; value?: string | null; warn?: boolean }) {
  return (
    <View>
      <Txt size="sm" muted>{label.toUpperCase()}</Txt>
      <Txt bold color={warn ? colors.danger : undefined}>{value || "—"}</Txt>
    </View>
  );
}

function Cell({ adm, order, now, onPress }: { adm: SheetAdministration; order: SheetOrder; now: Date; onPress: () => void }) {
  const at = new Date(adm.scheduled_at);
  const urgency = taskUrgency(adm.status, at, now);
  const c = adm.status === "omitida" ? { bg: colors.surfaceAlt, fg: colors.danger } : adm.status === "no_aplica" ? urgencyColors.futura : urgencyColors[urgency];
  const ring = adm.status === "pendiente" && (urgency === "atrasada" || urgency === "ahora");
  const off = fmtTime(at).slice(-2) !== "00" || adm.unscheduled;
  let main: string;
  if (adm.status === "aplicada") main = order.kind === "monitoreo" ? String(adm.value) : "✓";
  else if (adm.status === "omitida") main = "✕";
  else if (adm.status === "no_aplica") main = "N/A";
  else main = off ? fmtTime(at) : "○";
  const sub = adm.status === "aplicada" ? adm.by?.initials : adm.unscheduled ? "extra" : null;
  const state = adm.status === "pendiente" ? (urgency === "atrasada" ? "atrasada" : "pendiente") : adm.status;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${order.name}, ${fmtTime(at)}: ${state}`}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: c.bg, borderWidth: ring ? 2 : 0, borderColor: c.fg, opacity: pressed ? 0.7 : 1 })}
    >
      <Text style={{ fontSize: main.length > 3 ? fontSize.sm : fontSize.lg, fontWeight: "800", color: c.fg }}>{main}</Text>
      {sub ? <Text style={{ fontSize: 12, fontWeight: "600", color: c.fg }}>{sub}</Text> : null}
    </Pressable>
  );
}

function RowMenu({ order, weight, patient, active, onExtra, onClose }: { order: SheetOrder; weight: number | null; patient: string; active: boolean; onExtra: () => void; onClose: () => void }) {
  const { signed } = useSession();
  const [stopping, setStopping] = useState(false);
  const [reason, setReason] = useState("");
  const live = active && order.status === "activa";

  async function stop() {
    const ok = await signed({ title: `Suspender ${order.name} · ${patient}`, roles: ["mvz"], run: (s) => stopOrder(db(), order.id, reason, s) });
    if (ok) onClose();
  }

  return (
    <Sheet open onClose={onClose} title={order.name}>
      <Txt size="lg">{orderDetail(order, weight)}</Txt>
      {order.notes ? <Txt muted>{order.notes}</Txt> : null}
      <Txt muted>Indicó: {order.author?.full_name ?? "—"} · {fmtDateTime(order.created_at)}</Txt>
      {order.status !== "activa" ? <Txt color={colors.danger}>{order.status === "suspendida" ? "Suspendida" : "Terminada"}{order.stop_reason ? ` · ${order.stop_reason}` : ""}</Txt> : null}
      {live && stopping ? (
        <>
          <Txt muted>Lo ya aplicado se conserva en la hoja; se quitan las aplicaciones futuras. Requiere PIN de MVZ.</Txt>
          <Field label="Motivo" value={reason} onChange={setReason} multiline autoFocus />
          <Row style={{ justifyContent: "flex-end" }}>
            <Btn label="Volver" variant="secondary" onPress={() => setStopping(false)} />
            <Btn label="Suspender indicación" variant="danger" onPress={stop} />
          </Row>
        </>
      ) : live ? (
        <Row style={{ justifyContent: "space-between" }}>
          <Btn label="Suspender…" variant="secondary" onPress={() => setStopping(true)} />
          <Btn label={order.kind === "monitoreo" ? "+ Medición extra" : "+ Aplicación extra"} onPress={onExtra} />
        </Row>
      ) : null}
    </Sheet>
  );
}

function OrderSheet({ sheet, meds, onClose }: { sheet: DaySheet; meds: Tables<"catalog_medications">[]; onClose: () => void }) {
  const { signed } = useSession();
  const weight = sheet.hosp.weight_kg;
  const [kind, setKind] = useState<Kind>("medicamento");
  const [name, setName] = useState("");
  const [medId, setMedId] = useState<string | null>(null);
  const [dose, setDose] = useState("");
  const [unit, setUnit] = useState<DoseUnit>("ml");
  const [conc, setConc] = useState("");
  const [route, setRoute] = useState<Route>("IV");
  const [frequency, setFrequency] = useState<Frequency>("BID");
  const [param, setParam] = useState<MonitoringParam>("fc");
  const [notes, setNotes] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const starts = useMemo(() => {
    const now = new Date();
    const first = nextSlotStart(now);
    const list = [{ value: now.toISOString(), label: "Ahora" }];
    for (let i = 0; i < 5; i++) {
      const d = new Date(first.getTime() + i * SLOT_HOURS * HOUR_MS);
      list.push({ value: d.toISOString(), label: fmtTime(d) });
    }
    return list;
  }, []);
  const [firstAt, setFirstAt] = useState(starts[1]!.value);

  const isMon = kind === "monitoreo";
  const isProc = kind === "procedimiento";
  const num = (v: string) => Number(v.replace(",", "."));
  const med = meds.find((m) => m.id === medId);
  const mgkg = mgPerKg({ dose: num(dose), unit, concentrationMgMl: conc ? num(conc) : null, weightKg: weight });
  const range = checkRange(mgkg, med?.min_mg_kg, med?.max_mg_kg);
  const preview = generateSchedule(frequency, new Date(firstAt), new Date(firstAt), new Date(new Date(firstAt).getTime() + 24 * HOUR_MS));
  const matches = name.trim().length && !medId ? meds.filter((m) => m.name.toLowerCase().includes(name.trim().toLowerCase())).slice(0, 6) : [];

  function pick(m: Tables<"catalog_medications">) {
    setName(m.name);
    setMedId(m.id);
    if (m.concentration_mg_ml) setConc(String(m.concentration_mg_ml));
    if (m.default_unit) setUnit(m.default_unit as DoseUnit);
    if (m.default_route) setRoute(m.default_route as Route);
    if (m.default_unit === "ml/h") setKind("fluido");
  }

  async function save() {
    const finalName = isMon ? MONITORING_PARAMS[param].label : name.trim();
    if (!finalName) return setProblem("Escribe el nombre.");
    if (!isMon && !isProc && !(num(dose) > 0)) return setProblem("Captura la dosis.");
    setProblem(null);
    const ok = await signed({
      title: `Indicar ${finalName} · ${sheet.hosp.patient.name}`,
      roles: ["mvz"],
      run: (s) =>
        createOrder(db(), sheet.hosp.id, {
          kind, name: finalName, frequency, first_at: firstAt,
          ...(isMon ? { param } : {}),
          ...(!isMon && !isProc ? { dose: num(dose), unit, route } : {}),
          ...(conc && !isMon && !isProc ? { concentration_mg_ml: num(conc) } : {}),
          ...(medId ? { medication_id: medId } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }, s),
    });
    if (ok) onClose();
  }

  return (
    <Sheet open onClose={onClose} title="Nueva indicación" width={860}>
      <Choice label="Tipo" value={kind} options={KINDS} onChange={setKind} />
      {isMon ? (
        <Choice label="Parámetro" value={param} options={Object.entries(MONITORING_PARAMS).map(([value, v]) => ({ value: value as MonitoringParam, label: `${v.label} (${v.unit})` }))} onChange={setParam} />
      ) : (
        <View style={{ gap: spacing.sm }}>
          <Field label={isProc ? "Procedimiento o cuidado" : "Nombre"} value={name} onChange={(v) => { setName(v); setMedId(null); }} placeholder={isProc ? "Ej. Cambio de vendaje" : "Escribe para buscar en el catálogo"} />
          {matches.length ? (
            <Row>{matches.map((m) => <Btn key={m.id} label={m.name} variant="secondary" small onPress={() => pick(m)} />)}</Row>
          ) : null}
        </View>
      )}
      {!isMon && !isProc ? (
        <>
          <Row>
            <Field label="Dosis" value={dose} onChange={setDose} keyboardType="decimal-pad" flex={1} />
            <Field label="Concentración (mg/ml)" value={conc} onChange={setConc} keyboardType="decimal-pad" hint="Del frasco. Opcional." flex={1} />
          </Row>
          <Choice label="Unidad" value={unit} options={DOSE_UNITS.map((u) => ({ value: u, label: u }))} onChange={setUnit} />
          <Choice label="Vía" value={route} options={ROUTES.map((r) => ({ value: r, label: r }))} onChange={setRoute} />
        </>
      ) : null}
      <Choice label="Frecuencia" value={frequency} options={FREQUENCIES.map((f) => ({ value: f, label: SHORT_FREQ[f] }))} onChange={setFrequency} />
      <Choice label="Primera aplicación" value={firstAt} options={starts} onChange={setFirstAt} />
      <Field label="Notas" value={notes} onChange={setNotes} />

      <Card style={{ backgroundColor: colors.surfaceAlt, gap: 4 }}>
        {!isMon && !isProc ? (
          mgkg != null ? (
            <Txt size="lg">Equivale a <Txt size="lg" bold>{mgkg} mg/kg</Txt> con peso de {weight} kg.</Txt>
          ) : (
            <Txt muted>{weight ? "Con dosis en ml y concentración (o dosis en mg) se calcula mg/kg." : "Sin peso registrado: no se puede calcular mg/kg."}</Txt>
          )
        ) : null}
        {range === "alta" || range === "baja" ? <Txt bold color={colors.warning}>⚠ Dosis {range} respecto al rango del catálogo ({med?.min_mg_kg ?? "–"}–{med?.max_mg_kg ?? "–"} mg/kg).</Txt> : null}
        <Txt>Horario en 24 h: <Txt bold>{frequency === "PRN" ? "sin horario; se registra al aplicar" : preview.map(fmtTime).join(" · ")}</Txt></Txt>
      </Card>

      <ErrorNote>{problem}</ErrorNote>
      <Row style={{ justifyContent: "flex-end" }}>
        <Btn label="Cancelar" variant="secondary" onPress={onClose} />
        <Btn label="Firmar y agregar (PIN de MVZ)" onPress={save} />
      </Row>
    </Sheet>
  );
}

function HeaderSheet({ sheet, onClose }: { sheet: DaySheet; onClose: () => void }) {
  const { signed } = useSession();
  const { hosp } = sheet;
  const cages = useQuery({ queryKey: ["cages"], queryFn: () => listCages(db()) });
  const [weight, setWeight] = useState(hosp.weight_kg ? String(hosp.weight_kg) : "");
  const [obs, setObs] = useState(hosp.observations ?? "");
  const [cage, setCage] = useState(hosp.cage?.id ?? "");
  const free = (cages.data ?? []).filter((c) => c.id === hosp.cage?.id || !c.hospitalizations.some((h) => !h.ended_at));

  async function save() {
    const w = Number(weight.replace(",", "."));
    const ok = await signed({
      title: `Actualizar datos de ${hosp.patient.name}`,
      roles: ["mvz", "tecnico", "admin"],
      run: (s) => updateHospitalization(db(), hosp.id, { weight_kg: weight && w > 0 ? w : null, observations: obs, cage_id: cage || null }, s),
    });
    if (ok) onClose();
  }

  return (
    <Sheet open onClose={onClose} title="Peso y datos">
      <Field label="Peso (kg)" value={weight} onChange={setWeight} keyboardType="decimal-pad" hint="Cambia el cálculo de mg/kg de toda la hoja." />
      <Choice label="Jaula" value={cage} options={[{ value: "", label: "Sin jaula" }, ...free.map((c) => ({ value: c.id, label: c.name }))]} onChange={setCage} />
      <Field label="Observaciones" value={obs} onChange={setObs} multiline />
      <Row style={{ justifyContent: "flex-end" }}>
        <Btn label="Cancelar" variant="secondary" onPress={onClose} />
        <Btn label="Guardar" onPress={save} />
      </Row>
    </Sheet>
  );
}

function Supplies({ sheet, canEdit }: { sheet: DaySheet; canEdit: boolean }) {
  const { lastStaffId } = useSession();
  const set = useAction(({ id, qty }: { id: string; qty: number }) => setSupply(db(), sheet.hosp.id, sheet.day, id, qty, lastStaffId));
  return (
    <Card style={{ gap: spacing.md }}>
      <Txt size="lg" bold>Material del día</Txt>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
        {sheet.catalog.map((c) => {
          const qty = sheet.supplies.find((x) => x.supply_id === c.id)?.quantity ?? 0;
          return (
            <View key={c.id} style={{ width: 290, flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.sm }}>
              <Txt style={{ flex: 1 }} numberOfLines={1}>{c.name}</Txt>
              {canEdit ? <Btn label="−" variant="secondary" small accessibilityLabel={`Quitar ${c.name}`} disabled={qty === 0 || set.busy} onPress={() => set.run({ id: c.id, qty: qty - 1 })} style={{ width: 48, paddingHorizontal: 0 }} /> : null}
              <Txt size="xl" bold style={{ width: 36, textAlign: "center" }}>{qty}</Txt>
              {canEdit ? <Btn label="+" variant="secondary" small accessibilityLabel={`Agregar ${c.name}`} disabled={set.busy} onPress={() => set.run({ id: c.id, qty: qty + 1 })} style={{ width: 48, paddingHorizontal: 0 }} /> : null}
            </View>
          );
        })}
      </View>
      <ErrorNote>{set.error}</ErrorNote>
    </Card>
  );
}
