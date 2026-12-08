import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { TRIAGE_INFO, TRIAGE_LEVELS, VISIT_STATUS_LABEL, age, fmtDateTime, fmtDayShort, sexText, triageSchema, type TriageLevel } from "@mvz/core";
import { triageColors } from "@mvz/ui-tokens";
import {
  admitPatient, dischargePatient, fetchVisit, listCages, listConsentTemplates, saveConsent, saveSoap, saveTriage, startConsult, verifyPin, type Enums,
} from "@mvz/db";
import { db } from "@/lib/db";
import { useAction, useRealtime } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { Detail } from "@/ui/frame";
import { Badge, Btn, Card, Choice, ErrorNote, Field, Loading, Row, Sheet, Txt, colors, radius, spacing } from "@/ui/kit";
import { SignaturePad } from "@/ui/signature";
import { TriageBadge, Vital } from "@/ui/triage";

type Visit = Awaited<ReturnType<typeof fetchVisit>>;
type ModalName = "triage" | "soap" | "admit" | "discharge" | "consent" | null;

const OUTCOMES: { value: Enums<"discharge_outcome">; label: string }[] = [
  { value: "alta", label: "Alta médica" }, { value: "alta_voluntaria", label: "Alta voluntaria" }, { value: "referido", label: "Referido" },
  { value: "fallecido", label: "Fallecido" }, { value: "eutanasia", label: "Eutanasia" },
];
const latest = <T extends { created_at: string }>(list: T[]) => [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
const num = (v: string) => Number(v.replace(",", "."));

export default function VisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useRealtime(["visits"]);
  const visit = useQuery({ queryKey: ["visit", id], queryFn: () => fetchVisit(db(), id) });
  const [modal, setModal] = useState<ModalName>(null);
  const start = useAction(() => startConsult(db(), id));

  if (visit.isPending) return <Detail title="Visita" back="/recepcion"><Loading /></Detail>;
  if (visit.isError) return <Detail title="Visita" back="/recepcion"><ErrorNote>No se pudo cargar la visita. Revisa el WiFi.</ErrorNote></Detail>;

  const v = visit.data;
  const p = v.patient;
  const open = !["alta", "cancelada"].includes(v.status);
  const triage = latest(v.triage);
  const notes = latest(v.soap_notes);
  const hosp = v.hospitalizations;
  const discharge = v.discharges;

  return (
    <Detail title={`${p.name} · ${VISIT_STATUS_LABEL[v.status]}`} back="/recepcion">
      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size="lg" bold>{[p.species, p.breed, sexText(p), age(p.birth_date)].filter(Boolean).join(" · ")}</Txt>
            <Txt muted>Tutor: {p.owner.full_name} · {p.owner.phone}</Txt>
            {p.allergies ? <Txt bold color={colors.danger}>⚠ Alergias: {p.allergies}</Txt> : null}
          </View>
          <View style={{ alignItems: "flex-end", gap: 6 }}>
            <TriageBadge level={v.triage_level} />
            {v.mvz ? <Txt size="sm" muted>Atiende: {v.mvz.full_name}</Txt> : null}
          </View>
        </View>
        <Txt size="lg"><Txt size="lg" bold>Motivo: </Txt>{v.reason}</Txt>
        <Txt size="sm" muted>Llegó {fmtDateTime(v.arrived_at)}</Txt>
      </Card>

      {open ? (
        <Row>
          <Btn label={triage.length ? "Repetir triage" : "Hacer triage"} variant={triage.length ? "secondary" : "primary"} onPress={() => setModal("triage")} />
          {["recepcion", "triage"].includes(v.status) ? <Btn label="Pasar a consulta" variant="secondary" busy={start.busy} onPress={() => start.run(undefined)} /> : null}
          <Btn label="+ Nota de consulta" variant="secondary" onPress={() => setModal("soap")} />
          <Btn label="Consentimiento" variant="secondary" onPress={() => setModal("consent")} />
          {v.status !== "hospitalizado" ? <Btn label="Hospitalizar" onPress={() => setModal("admit")} /> : null}
          <Btn label="Dar de alta" variant={v.status === "hospitalizado" ? "primary" : "secondary"} onPress={() => setModal("discharge")} />
        </Row>
      ) : null}
      {hosp ? <Btn label="Ver orden terapéutica →" variant="ghost" onPress={() => router.push({ pathname: "/hoja/[id]", params: { id: hosp.id } })} style={{ alignSelf: "flex-start" }} /> : null}
      <ErrorNote>{start.error}</ErrorNote>

      {discharge ? (
        <Card style={{ gap: spacing.sm, borderColor: colors.success }}>
          <Txt size="lg" bold>Alta · {OUTCOMES.find((o) => o.value === discharge.outcome)?.label}</Txt>
          <Txt size="sm" muted>{fmtDateTime(discharge.created_at)}</Txt>
          <Block label="Resumen" text={discharge.summary} />
          <Block label="Indicaciones para casa" text={discharge.home_instructions} />
          <Block label="Medicamentos" text={discharge.medications} />
          {discharge.recheck_date ? <Txt bold>Revisión: {fmtDayShort(discharge.recheck_date)}</Txt> : null}
        </Card>
      ) : null}

      <View style={{ flexDirection: "row", gap: spacing.lg, alignItems: "flex-start" }}>
        <Card style={{ flex: 1, gap: spacing.md }}>
          <Txt size="lg" bold>Triage</Txt>
          {triage.length ? triage.slice(0, 2).map((t, i) => (
            <View key={t.id} style={{ gap: spacing.sm, opacity: i ? 0.6 : 1 }}>
              <Row style={{ justifyContent: "space-between" }}><TriageBadge level={t.level} /><Txt size="sm" muted>{fmtDateTime(t.created_at)}</Txt></Row>
              <Row>
                <Vital label="Peso" value={t.weight_kg} unit="kg" /><Vital label="FC" value={t.fc} unit="lpm" /><Vital label="FR" value={t.fr} unit="rpm" />
                <Vital label="T°" value={t.temp} unit="°C" /><Vital label="TLLC" value={t.tllc} unit="s" /><Vital label="Dolor" value={t.dolor} unit="/10" />
              </Row>
              {t.mucosas ? <Txt>Mucosas: {t.mucosas}</Txt> : null}
              {t.notes ? <Txt muted>{t.notes}</Txt> : null}
            </View>
          )) : <Txt muted>Aún sin triage.</Txt>}
        </Card>
        <Card style={{ flex: 1, gap: spacing.md }}>
          <Txt size="lg" bold>Notas de consulta</Txt>
          {notes.length ? notes.map((n) => (
            <View key={n.id} style={{ gap: 4 }}>
              <Txt size="sm" muted>{n.author.full_name} · {fmtDateTime(n.created_at)}</Txt>
              {n.dx_presuntivo ? <Txt bold>Dx presuntivo: {n.dx_presuntivo}</Txt> : null}
              {n.dx_definitivo ? <Txt bold>Dx definitivo: {n.dx_definitivo}</Txt> : null}
              <Block label="S" text={n.subjective} /><Block label="O" text={n.objective} /><Block label="A" text={n.assessment} /><Block label="P" text={n.plan} />
            </View>
          )) : <Txt muted>Aún sin notas.</Txt>}
        </Card>
      </View>

      {v.consents.length ? (
        <Card style={{ gap: 4 }}>
          <Txt size="lg" bold>Consentimientos firmados</Txt>
          {v.consents.map((c) => <Txt key={c.id}>{c.title} · {c.signer_name} · {fmtDateTime(c.signed_at)}</Txt>)}
        </Card>
      ) : null}

      {modal === "triage" ? <TriageSheet visit={v} lastWeight={triage[0]?.weight_kg ?? null} onClose={() => setModal(null)} /> : null}
      {modal === "soap" ? <SoapSheet visit={v} last={notes[0]} onClose={() => setModal(null)} /> : null}
      {modal === "admit" ? <AdmitSheet visit={v} weight={triage[0]?.weight_kg ?? null} dx={notes[0]?.dx_presuntivo ?? ""} onClose={() => setModal(null)} /> : null}
      {modal === "discharge" ? <DischargeSheet visit={v} onClose={() => setModal(null)} /> : null}
      {modal === "consent" ? <ConsentSheet visit={v} onClose={() => setModal(null)} /> : null}
    </Detail>
  );
}

function Block({ label, text }: { label: string; text: string | null }) {
  if (!text) return null;
  return <Txt><Txt bold>{label}: </Txt>{text}</Txt>;
}

function TriageSheet({ visit, lastWeight, onClose }: { visit: Visit; lastWeight: number | null; onClose: () => void }) {
  const { signed } = useSession();
  const [level, setLevel] = useState<TriageLevel | null>(null);
  const [f, setF] = useState({ weight_kg: lastWeight ? String(lastWeight) : "", fc: "", fr: "", temp: "", tllc: "", dolor: "", mucosas: "", notes: "" });
  const [problem, setProblem] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });

  async function save() {
    if (!level) return setProblem("Elige el nivel de urgencia.");
    const clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, ["mucosas", "notes"].includes(k) ? v : v.replace(",", ".")]));
    const parsed = triageSchema.safeParse({ ...clean, level });
    if (!parsed.success) return setProblem("Revisa los valores: alguno está fuera de lo posible.");
    setProblem(null);
    const ok = await signed({
      title: `Triage de ${visit.patient.name}`,
      run: async (s) => {
        await verifyPin(db(), s);
        await saveTriage(db(), visit.id, parsed.data, s.staffId);
      },
    });
    if (ok) onClose();
  }

  return (
    <Sheet open onClose={onClose} title={`Triage · ${visit.patient.name}`} width={900}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
        {TRIAGE_LEVELS.map((l) => (
          <Pressable
            key={l}
            accessibilityRole="radio"
            accessibilityState={{ selected: level === l }}
            accessibilityLabel={TRIAGE_INFO[l].label}
            onPress={() => { setLevel(l); setProblem(null); }}
            style={{ width: "48%", minHeight: 92, borderRadius: radius.md, padding: spacing.md, backgroundColor: triageColors[l].bg, borderWidth: 4, borderColor: level === l ? colors.text : "transparent", opacity: level && level !== l ? 0.55 : 1 }}
          >
            <Txt size="lg" bold color={triageColors[l].fg}>{TRIAGE_INFO[l].label}</Txt>
            <Txt size="sm" color={triageColors[l].fg}>{TRIAGE_INFO[l].description}</Txt>
          </Pressable>
        ))}
      </View>
      <Row>
        <Field label="Peso (kg)" value={f.weight_kg} onChange={set("weight_kg")} keyboardType="decimal-pad" flex={1} />
        <Field label="FC (lpm)" value={f.fc} onChange={set("fc")} keyboardType="number-pad" flex={1} />
        <Field label="FR (rpm)" value={f.fr} onChange={set("fr")} keyboardType="number-pad" flex={1} />
      </Row>
      <Row>
        <Field label="T° (°C)" value={f.temp} onChange={set("temp")} keyboardType="decimal-pad" flex={1} />
        <Field label="TLLC (s)" value={f.tllc} onChange={set("tllc")} keyboardType="decimal-pad" flex={1} />
        <Field label="Dolor (0–10)" value={f.dolor} onChange={set("dolor")} keyboardType="number-pad" flex={1} />
      </Row>
      <Choice label="Mucosas" value={f.mucosas || null} options={["Rosas", "Pálidas", "Ictéricas", "Cianóticas", "Congestivas"].map((m) => ({ value: m, label: m }))} onChange={set("mucosas")} />
      <Field label="Notas" value={f.notes} onChange={set("notes")} />
      <ErrorNote>{problem}</ErrorNote>
      <Row style={{ justifyContent: "flex-end" }}>
        <Btn label="Cancelar" variant="secondary" onPress={onClose} />
        <Btn label="Guardar triage" onPress={save} />
      </Row>
    </Sheet>
  );
}

function SoapSheet({ visit, last, onClose }: { visit: Visit; last?: Visit["soap_notes"][number]; onClose: () => void }) {
  const { signed } = useSession();
  const [f, setF] = useState({ subjective: "", objective: "", assessment: "", plan: "", dx_presuntivo: last?.dx_presuntivo ?? "", dx_definitivo: last?.dx_definitivo ?? "" });
  const [problem, setProblem] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });

  async function save() {
    if (!Object.values(f).some((v) => v.trim())) return setProblem("La nota está vacía.");
    const ok = await signed({ title: `Nota de consulta · ${visit.patient.name}`, roles: ["mvz"], run: (s) => saveSoap(db(), visit.id, f, s) });
    if (ok) onClose();
  }

  return (
    <Sheet open onClose={onClose} title={`Nota de consulta · ${visit.patient.name}`} width={960}>
      <Row>
        <Field label="S · Subjetivo (lo que cuenta el tutor)" value={f.subjective} onChange={set("subjective")} multiline flex={1} />
        <Field label="O · Objetivo (examen y resultados)" value={f.objective} onChange={set("objective")} multiline flex={1} />
      </Row>
      <Row>
        <Field label="A · Análisis" value={f.assessment} onChange={set("assessment")} multiline flex={1} />
        <Field label="P · Plan" value={f.plan} onChange={set("plan")} multiline flex={1} />
      </Row>
      <Row>
        <Field label="Dx presuntivo" value={f.dx_presuntivo} onChange={set("dx_presuntivo")} flex={1} />
        <Field label="Dx definitivo" value={f.dx_definitivo} onChange={set("dx_definitivo")} flex={1} />
      </Row>
      <Txt size="sm" muted>Las notas no se editan después: si algo cambia, agrega otra nota.</Txt>
      <ErrorNote>{problem}</ErrorNote>
      <Row style={{ justifyContent: "flex-end" }}>
        <Btn label="Cancelar" variant="secondary" onPress={onClose} />
        <Btn label="Firmar nota (PIN de MVZ)" onPress={save} />
      </Row>
    </Sheet>
  );
}

function AdmitSheet({ visit, weight: w0, dx: dx0, onClose }: { visit: Visit; weight: number | null; dx: string; onClose: () => void }) {
  const { signed } = useSession();
  const cages = useQuery({ queryKey: ["cages"], queryFn: () => listCages(db()) });
  const [cage, setCage] = useState("");
  const [weight, setWeight] = useState(w0 ? String(w0) : "");
  const [dx, setDx] = useState(dx0);
  const [obs, setObs] = useState("");
  const free = (cages.data ?? []).filter((c) => !c.hospitalizations.some((h) => !h.ended_at));

  async function save() {
    let hospId: string | undefined;
    const ok = await signed({
      title: `Hospitalizar a ${visit.patient.name}`,
      roles: ["mvz"],
      run: async (s) => {
        hospId = (await admitPatient(db(), visit.id, { cage_id: cage || null, weight_kg: weight && num(weight) > 0 ? num(weight) : null, dx_presuntivo: dx, observations: obs }, s)).id;
      },
    });
    if (ok && hospId) {
      onClose();
      router.replace({ pathname: "/hoja/[id]", params: { id: hospId } });
    }
  }

  return (
    <Sheet open onClose={onClose} title={`Hospitalizar a ${visit.patient.name}`} width={760}>
      <Choice label="Jaula" value={cage} options={[{ value: "", label: "Sin asignar" }, ...free.map((c) => ({ value: c.id, label: c.name }))]} onChange={setCage} />
      <Row>
        <Field label="Peso (kg)" value={weight} onChange={setWeight} keyboardType="decimal-pad" hint="Necesario para calcular mg/kg." flex={1} />
        <Field label="Dx presuntivo" value={dx} onChange={setDx} flex={2} />
      </Row>
      <Field label="Observaciones" value={obs} onChange={setObs} multiline placeholder="Ayuno, cuidados especiales, qué avisar…" />
      <Row style={{ justifyContent: "flex-end" }}>
        <Btn label="Cancelar" variant="secondary" onPress={onClose} />
        <Btn label="Hospitalizar (PIN de MVZ)" onPress={save} />
      </Row>
    </Sheet>
  );
}

function DischargeSheet({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const { signed } = useSession();
  const [f, setF] = useState({ outcome: "alta" as Enums<"discharge_outcome">, summary: "", home_instructions: "", medications: "", recheck_date: "", followup_call_date: "" });
  const [problem, setProblem] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const died = f.outcome === "fallecido" || f.outcome === "eutanasia";
  const dateOk = (d: string) => !d || /^\d{4}-\d{2}-\d{2}$/.test(d);

  async function save() {
    if (!dateOk(f.recheck_date) || !dateOk(f.followup_call_date)) return setProblem("Las fechas van como AAAA-MM-DD.");
    setProblem(null);
    const ok = await signed({
      title: `Egreso de ${visit.patient.name}`,
      roles: ["mvz"],
      run: (s) => dischargePatient(db(), visit.id, { ...f, recheck_date: died ? null : f.recheck_date || null, followup_call_date: died ? null : f.followup_call_date || null }, s),
    });
    if (ok) onClose();
  }

  return (
    <Sheet open onClose={onClose} title={`Dar de alta a ${visit.patient.name}`} width={960}>
      {visit.status === "hospitalizado" ? (
        <View style={{ backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: spacing.md }}>
          <Txt>Se cerrará la hospitalización y se terminarán todas sus indicaciones activas.</Txt>
        </View>
      ) : null}
      <Choice label="Tipo de egreso" value={f.outcome} options={OUTCOMES} onChange={(v) => setF({ ...f, outcome: v })} />
      <Field label="Resumen de la atención" value={f.summary} onChange={set("summary")} multiline />
      {!died ? (
        <>
          <Row>
            <Field label="Indicaciones para casa" value={f.home_instructions} onChange={set("home_instructions")} multiline flex={1} placeholder="Dieta, reposo, signos de alarma…" />
            <Field label="Medicamentos para casa" value={f.medications} onChange={set("medications")} multiline flex={1} placeholder="Nombre, dosis, cada cuánto, cuántos días" />
          </Row>
          <Row>
            <Field label="Revisión (AAAA-MM-DD)" value={f.recheck_date} onChange={set("recheck_date")} keyboardType="numbers-and-punctuation" hint="Crea recordatorio de revisión." flex={1} />
            <Field label="Llamada de seguimiento (AAAA-MM-DD)" value={f.followup_call_date} onChange={set("followup_call_date")} keyboardType="numbers-and-punctuation" hint="Crea recordatorio para llamar." flex={1} />
          </Row>
        </>
      ) : null}
      <ErrorNote>{problem}</ErrorNote>
      <Row style={{ justifyContent: "flex-end" }}>
        <Btn label="Cancelar" variant="secondary" onPress={onClose} />
        <Btn label="Confirmar egreso (PIN de MVZ)" onPress={save} />
      </Row>
    </Sheet>
  );
}

function ConsentSheet({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const { lastStaffId } = useSession();
  const templates = useQuery({ queryKey: ["consent-templates"], queryFn: () => listConsentTemplates(db()) });
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const template = templates.data?.find((t) => t.id === templateId);
  const save = useAction(
    () => saveConsent(db(), { visitId: visit.id, ownerId: visit.patient.owner.id, patientId: visit.patient.id, kind: template!.kind, title: template!.title, body: template!.body, signerName: visit.patient.owner.full_name, staffId: lastStaffId, signature: { data: svg!, type: "image/svg+xml" } }),
    { onDone: onClose },
  );
  return (
    <Sheet open onClose={onClose} title="Consentimiento" width={760}>
      {templates.isPending ? <Loading /> : !templates.data?.length ? <Txt muted>La clínica aún no carga plantillas de consentimiento en el backoffice (Catálogos → Consentimientos).</Txt> : (
        <Choice label="Documento" value={templateId} options={(templates.data ?? []).map((t) => ({ value: t.id, label: t.title }))} onChange={(v) => { setTemplateId(v); setSvg(null); }} />
      )}
      {template ? (
        <>
          <Txt muted>Entrega la tablet a {visit.patient.owner.full_name} para que lea y firme.</Txt>
          <Card style={{ backgroundColor: colors.surfaceAlt }}><Txt size="lg">{template.body}</Txt></Card>
          <SignaturePad key={template.id} onChange={setSvg} />
          <ErrorNote>{save.error}</ErrorNote>
          <Row style={{ justifyContent: "flex-end" }}>
            <Btn label="Cancelar" variant="secondary" onPress={onClose} />
            <Btn label="Acepto y firmo" disabled={!svg} busy={save.busy} onPress={() => save.run(undefined)} />
          </Row>
        </>
      ) : null}
      {!template && templates.data?.length ? <Badge label="Elige el documento a firmar" /> : null}
    </Sheet>
  );
}
