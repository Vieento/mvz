import { useState } from "react";
import { View } from "react-native";
import { FREQUENCY_LABEL, MONITORING_PARAMS, doseText, fmtDateTime, mgPerKg, mlKgDay, type DoseUnit, type Frequency, type MonitoringParam } from "@mvz/core";
import { recordAdministration, recordUnscheduled, undoAdministration } from "@mvz/db";
import { db } from "@/lib/db";
import { useSession } from "@/lib/session";
import { Btn, Card, ErrorNote, Field, Row, Sheet, Txt, colors, spacing } from "./kit";

export type RecordOrder = { id: string; kind: string; name: string; dose: number | null; unit: string | null; route: string | null; frequency: string; param: string | null; concentration_mg_ml: number | null };
export type RecordAdm = { id: string; scheduled_at: string; status: string; value?: number | null; note?: string | null; done_at?: string | null; unscheduled?: boolean; by?: { full_name: string } | null };

export function orderDetail(o: RecordOrder, weight: number | null): string {
  if (o.kind === "monitoreo") return FREQUENCY_LABEL[o.frequency as Frequency] ?? o.frequency;
  const parts = [doseText(o)];
  const mgkg = mgPerKg({ dose: o.dose ?? 0, unit: (o.unit ?? "ml") as DoseUnit, concentrationMgMl: o.concentration_mg_ml, weightKg: weight });
  if (mgkg != null) parts.push(`${mgkg} mg/kg`);
  if (o.kind === "fluido" && o.unit === "ml/h" && o.dose && weight) parts.push(`${mlKgDay(o.dose, weight)} ml/kg/día`);
  return parts.filter(Boolean).join(" · ");
}

/**
 * Registrar una celda de la orden: aplicada (con valor si es monitoreo) u omitida con motivo.
 * `adm` nulo = registro extra fuera de horario (PRN o medición adicional).
 */
export function RecordSheet({ patient, order, adm, weight, canRecord, onClose }: { patient: string; order: RecordOrder; adm: RecordAdm | null; weight: number | null; canRecord: boolean; onClose: () => void }) {
  const { signed } = useSession();
  const isMon = order.kind === "monitoreo";
  const param = isMon ? MONITORING_PARAMS[order.param as MonitoringParam] : null;
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [skipping, setSkipping] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const pending = !adm || adm.status === "pendiente";
  const num = Number(value.replace(",", "."));
  const valueOk = !isMon || (value.trim() !== "" && !Number.isNaN(num) && (!param || (num >= param.min && num <= param.max)));
  const what = `${order.name}${isMon ? ` ${value} ${param?.unit ?? ""}` : order.dose != null ? ` ${order.dose} ${order.unit ?? ""}` : ""} · ${patient}`;

  async function apply() {
    if (!valueOk) return setProblem(`Captura un valor entre ${param?.min} y ${param?.max}.`);
    const data = { value: isMon ? num : null, note: note.trim() || null };
    const ok = await signed({
      title: `Registrar: ${what}`,
      roles: ["mvz", "tecnico"],
      queueLabel: what,
      run: (s) => (adm ? recordAdministration(db(), adm.id, { status: "aplicada", ...data }, s) : recordUnscheduled(db(), order.id, data, s)),
    });
    if (ok) onClose();
  }

  async function skip() {
    if (!adm) return;
    if (!note.trim()) return setProblem("Escribe por qué no se aplicó.");
    const ok = await signed({
      title: `No se aplicó: ${order.name} · ${patient}`,
      roles: ["mvz", "tecnico"],
      queueLabel: `Omisión de ${order.name} · ${patient}`,
      run: (s) => recordAdministration(db(), adm.id, { status: "omitida", note: note.trim() }, s),
    });
    if (ok) onClose();
  }

  async function undo() {
    if (!adm) return;
    const ok = await signed({ title: `Deshacer registro: ${order.name} · ${patient}`, roles: ["mvz", "tecnico"], run: (s) => undoAdministration(db(), adm.id, s) });
    if (ok) onClose();
  }

  return (
    <Sheet open onClose={onClose} title={`${order.name} · ${patient}`}>
      <View style={{ gap: 4 }}>
        <Txt size="lg">{orderDetail(order, weight)}</Txt>
        <Txt muted>{adm ? `Programada: ${fmtDateTime(adm.scheduled_at)}${adm.unscheduled ? " (registro extra)" : ""}` : "Registro extra: se guarda con la hora actual."}</Txt>
      </View>

      {adm && !pending ? (
        <Card style={{ backgroundColor: colors.surfaceAlt, gap: 4 }}>
          <Txt bold size="lg">
            {adm.status === "aplicada" ? "Aplicada" : adm.status === "omitida" ? "Omitida" : "No aplica"}
            {adm.value != null ? ` · ${adm.value} ${param?.unit ?? ""}` : ""}
          </Txt>
          <Txt muted>{adm.by?.full_name ?? "—"}{adm.done_at ? ` · ${fmtDateTime(adm.done_at)}` : ""}</Txt>
          {adm.note ? <Txt>Nota: {adm.note}</Txt> : null}
        </Card>
      ) : null}

      {pending && canRecord ? (
        <>
          {isMon && !skipping ? (
            <Field label={`${param?.label ?? order.name} (${param?.unit ?? ""})`} value={value} onChange={(v) => { setValue(v); setProblem(null); }} keyboardType="decimal-pad" autoFocus style={{ fontSize: 32, minHeight: 72, textAlign: "center" }} />
          ) : null}
          <Field label={skipping ? "Motivo (obligatorio)" : "Nota (opcional)"} value={note} onChange={(v) => { setNote(v); setProblem(null); }} multiline />
          <ErrorNote>{problem}</ErrorNote>
          {skipping ? (
            <Row style={{ justifyContent: "flex-end" }}>
              <Btn label="Volver" variant="secondary" onPress={() => setSkipping(false)} />
              <Btn label="Confirmar que no se aplicó" variant="danger" onPress={skip} />
            </Row>
          ) : (
            <Row style={{ justifyContent: "space-between" }}>
              {adm ? <Btn label="No se aplicó…" variant="secondary" onPress={() => { setSkipping(true); setProblem(null); }} /> : <View />}
              <Btn label={isMon ? "Guardar valor" : "Marcar aplicada"} onPress={apply} style={{ minWidth: 240 }} />
            </Row>
          )}
        </>
      ) : null}

      {adm && !pending && canRecord ? (
        <Row style={{ justifyContent: "flex-end" }}>
          <Btn label="Deshacer registro" variant="secondary" onPress={undo} />
        </Row>
      ) : null}
      {!canRecord ? <Txt muted>La hospitalización ya terminó: solo consulta.</Txt> : null}
    </Sheet>
  );
}
