import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { SEXES, SPECIES, ownerSchema, patientSchema } from "@mvz/core";
import { acceptPrivacy, createOwner, createPatient, createVisit, listConsentTemplates, saveConsent, searchPatients, verifyPin } from "@mvz/db";
import { db } from "@/lib/db";
import { useSession } from "@/lib/session";
import { Detail } from "@/ui/frame";
import { Btn, Card, Choice, ErrorNote, Field, Row, Txt, colors, radius, spacing } from "@/ui/kit";
import { SignaturePad } from "@/ui/signature";

type Picked = { patientId: string; patientName: string; ownerId: string; ownerName: string; isNewOwner: boolean };
type Step = { name: "buscar" } | { name: "nuevo"; owner?: { id: string; name: string } } | { name: "privacidad"; picked: Picked } | { name: "motivo"; picked: Picked };

/** Registro de llegada: buscar o dar de alta, aviso de privacidad con firma y motivo de la visita. */
export default function ArrivalScreen() {
  const [step, setStep] = useState<Step>({ name: "buscar" });
  const title = step.name === "buscar" ? "Registrar llegada" : step.name === "nuevo" ? (step.owner ? `Nueva mascota de ${step.owner.name}` : "Paciente nuevo") : step.name === "privacidad" ? "Aviso de privacidad" : `Motivo de visita · ${step.picked.patientName}`;
  return (
    <Detail title={title} back="/recepcion">
      {step.name === "buscar" ? <Search onPick={(picked) => setStep({ name: "motivo", picked })} onNew={(owner) => setStep({ name: "nuevo", owner })} /> : null}
      {step.name === "nuevo" ? <NewPatient owner={step.owner} onBack={() => setStep({ name: "buscar" })} onDone={(picked) => setStep(picked.isNewOwner ? { name: "privacidad", picked } : { name: "motivo", picked })} /> : null}
      {step.name === "privacidad" ? <Privacy picked={step.picked} onDone={() => setStep({ name: "motivo", picked: step.picked })} /> : null}
      {step.name === "motivo" ? <Reason picked={step.picked} /> : null}
    </Detail>
  );
}

function Search({ onPick, onNew }: { onPick: (p: Picked) => void; onNew: (owner?: { id: string; name: string }) => void }) {
  const [term, setTerm] = useState("");
  const results = useQuery({ queryKey: ["search-patients", term], queryFn: () => searchPatients(db(), term), enabled: term.trim().length >= 2 });
  return (
    <>
      <Field label="Buscar por mascota, tutor o teléfono" value={term} onChange={setTerm} autoFocus placeholder="Ej. Mía, Carmen o 555…" />
      {results.data?.map((p) => (
        <Card key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Txt size="lg" bold>{p.name} <Txt muted>· {[p.species, p.breed].filter(Boolean).join(", ")}{p.deceased ? " · fallecido" : ""}</Txt></Txt>
            <Txt muted>{p.owner.full_name} · {p.owner.phone}</Txt>
          </View>
          <Btn label="+ Otra mascota" variant="ghost" small onPress={() => onNew({ id: p.owner.id, name: p.owner.full_name })} />
          <Btn label="Registrar visita" disabled={p.deceased} onPress={() => onPick({ patientId: p.id, patientName: p.name, ownerId: p.owner.id, ownerName: p.owner.full_name, isNewOwner: false })} />
        </Card>
      ))}
      {term.trim().length >= 2 && results.isSuccess && !results.data.length ? <Txt muted>Sin coincidencias. Dalo de alta como paciente nuevo.</Txt> : null}
      {results.isError ? <ErrorNote>No se pudo buscar. Revisa el WiFi.</ErrorNote> : null}
      <Btn label="Paciente nuevo" variant="secondary" onPress={() => onNew()} style={{ alignSelf: "flex-start" }} />
    </>
  );
}

function NewPatient({ owner, onBack, onDone }: { owner?: { id: string; name: string }; onBack: () => void; onDone: (p: Picked) => void }) {
  const [o, setO] = useState({ full_name: "", phone: "", phone_alt: "", email: "", address: "" });
  const [p, setP] = useState({ name: "", species: "Canino" as (typeof SPECIES)[number], breed: "", sex: "Macho" as (typeof SEXES)[number], neutered: false, birth_date: "", color: "", allergies: "" });
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const patient = patientSchema.safeParse({ ...p, birth_date: p.birth_date || undefined });
    if (!patient.success) return setProblem(p.name.trim() ? "Revisa los datos del paciente. La fecha va como AAAA-MM-DD." : "Escribe el nombre del paciente.");
    const ownerData = owner ? null : ownerSchema.safeParse({ ...o, privacy_accepted: false });
    if (ownerData && !ownerData.success) return setProblem("Revisa el nombre, el teléfono (mínimo 7 dígitos) y el correo del tutor.");
    setProblem(null);
    setBusy(true);
    try {
      let ownerId = owner?.id;
      let ownerName = owner?.name ?? "";
      if (ownerData?.success) {
        const created = await createOwner(db(), ownerData.data);
        ownerId = created.id;
        ownerName = created.full_name;
      }
      const created = await createPatient(db(), ownerId!, patient.data);
      onDone({ patientId: created.id, patientName: created.name, ownerId: ownerId!, ownerName, isNewOwner: !owner });
    } catch {
      setProblem("No se pudo guardar. Revisa el WiFi e intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!owner ? (
        <Card style={{ gap: spacing.md }}>
          <Txt size="lg" bold>Tutor</Txt>
          <Row>
            <Field label="Nombre completo" value={o.full_name} onChange={(v) => setO({ ...o, full_name: v })} autoFocus autoCapitalize="words" flex={2} />
            <Field label="Teléfono" value={o.phone} onChange={(v) => setO({ ...o, phone: v })} keyboardType="phone-pad" flex={1} />
          </Row>
          <Row>
            <Field label="Teléfono alterno" value={o.phone_alt} onChange={(v) => setO({ ...o, phone_alt: v })} keyboardType="phone-pad" flex={1} />
            <Field label="Correo" value={o.email} onChange={(v) => setO({ ...o, email: v })} keyboardType="email-address" autoCapitalize="none" flex={2} />
          </Row>
          <Field label="Domicilio" value={o.address} onChange={(v) => setO({ ...o, address: v })} />
        </Card>
      ) : null}
      <Card style={{ gap: spacing.md }}>
        <Txt size="lg" bold>Paciente</Txt>
        <Row>
          <Field label="Nombre" value={p.name} onChange={(v) => setP({ ...p, name: v })} autoCapitalize="words" autoFocus={!!owner} flex={1} />
          <Field label="Raza" value={p.breed} onChange={(v) => setP({ ...p, breed: v })} flex={1} />
        </Row>
        <Choice label="Especie" value={p.species} options={SPECIES.map((s) => ({ value: s, label: s }))} onChange={(species) => setP({ ...p, species })} />
        <Row style={{ alignItems: "flex-end" }}>
          <Choice label="Sexo" value={p.sex} options={SEXES.map((s) => ({ value: s, label: s }))} onChange={(sex) => setP({ ...p, sex })} />
          <Choice label="Esterilizado" value={p.neutered ? "si" : "no"} options={[{ value: "no", label: "No" }, { value: "si", label: "Sí" }]} onChange={(v) => setP({ ...p, neutered: v === "si" })} />
          <Field label="Nacimiento (AAAA-MM-DD)" value={p.birth_date} onChange={(v) => setP({ ...p, birth_date: v })} keyboardType="numbers-and-punctuation" hint="Aproximado si no se sabe." flex={1} />
        </Row>
        <Row>
          <Field label="Color / señas" value={p.color} onChange={(v) => setP({ ...p, color: v })} flex={1} />
          <Field label="Alergias" value={p.allergies} onChange={(v) => setP({ ...p, allergies: v })} flex={1} />
        </Row>
      </Card>
      <ErrorNote>{problem}</ErrorNote>
      <Row style={{ justifyContent: "space-between" }}>
        <Btn label="← Buscar" variant="secondary" onPress={onBack} />
        <Btn label="Guardar y continuar" busy={busy} onPress={save} />
      </Row>
    </>
  );
}

function Privacy({ picked, onDone }: { picked: Picked; onDone: () => void }) {
  const { lastStaffId } = useSession();
  const templates = useQuery({ queryKey: ["consent-templates"], queryFn: () => listConsentTemplates(db()) });
  const template = templates.data?.find((t) => t.kind === "privacidad");
  const [svg, setSvg] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function accept() {
    if (!template) return;
    setBusy(true);
    setProblem(null);
    try {
      await saveConsent(db(), { ownerId: picked.ownerId, patientId: picked.patientId, kind: "privacidad", title: template.title, body: template.body, signerName: picked.ownerName, staffId: lastStaffId, signature: { data: svg!, type: "image/svg+xml" } });
      await acceptPrivacy(db(), picked.ownerId);
      onDone();
    } catch {
      setProblem("No se pudo guardar la firma. Revisa el WiFi e intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  if (templates.isSuccess && !template) {
    return (
      <>
        <Txt muted>La clínica aún no carga su aviso de privacidad en el backoffice (Catálogos → Consentimientos). Puedes continuar; queda pendiente de aceptar.</Txt>
        <Btn label="Continuar" onPress={onDone} style={{ alignSelf: "flex-start" }} />
      </>
    );
  }
  return (
    <>
      <Txt muted>Entrega la tablet a {picked.ownerName} para que lea y firme.</Txt>
      <Card><Txt size="lg">{template?.body ?? "Cargando…"}</Txt></Card>
      <SignaturePad onChange={setSvg} />
      <ErrorNote>{problem}</ErrorNote>
      <Row style={{ justifyContent: "space-between" }}>
        <Btn label="Firmar después" variant="ghost" onPress={onDone} />
        <Btn label="Acepto y firmo" disabled={!svg || !template} busy={busy} onPress={accept} />
      </Row>
    </>
  );
}

const COMMON = ["Vómito", "Diarrea", "No come", "Decaído", "Cojera", "Herida", "Dificultad para respirar", "No orina", "Convulsión", "Vacunas / revisión"];

function Reason({ picked }: { picked: Picked }) {
  const { signed } = useSession();
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  async function save() {
    if (reason.trim().length < 3) return setProblem("Escribe el motivo de la visita.");
    let visitId: string | null = null;
    const ok = await signed({
      title: `Registrar llegada de ${picked.patientName}`,
      run: async (s) => {
        await verifyPin(db(), s);
        visitId = (await createVisit(db(), picked.patientId, reason, s.staffId)).id;
      },
    });
    if (ok && visitId) router.replace({ pathname: "/visita/[id]", params: { id: visitId } });
  }

  return (
    <>
      <Field label="¿Por qué viene hoy?" value={reason} onChange={(v) => { setReason(v); setProblem(null); }} multiline autoFocus placeholder="Ej. Vómito desde ayer, no quiere comer" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {COMMON.map((c) => (
          <Pressable key={c} accessibilityRole="button" accessibilityLabel={`Agregar: ${c}`} onPress={() => setReason((r) => (r.trim() ? `${r.trim()}, ${c.toLowerCase()}` : c))} style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt }}>
            <Txt>{c}</Txt>
          </Pressable>
        ))}
      </View>
      <ErrorNote>{problem}</ErrorNote>
      <Btn label="Registrar llegada" onPress={save} style={{ alignSelf: "flex-end", minWidth: 280 }} />
    </>
  );
}
