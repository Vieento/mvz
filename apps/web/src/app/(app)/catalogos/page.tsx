"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { DOSE_UNITS, ROUTES } from "@mvz/core";
import { q, type Enums } from "@mvz/db";
import { db } from "@/lib/db";
import { useAction } from "@/lib/hooks";
import { useAuth } from "@/app/providers";
import { Badge, Button, ErrorNote, Input, Loading, Modal, PageHeader, Select, Table, TextArea, cx } from "@/components/ui";

type TableName = "catalog_medications" | "catalog_supplies" | "catalog_cages" | "consent_templates";
type FieldDef = { key: string; label: string; type?: "text" | "number" | "textarea" | "select"; options?: readonly (string | { value: string; label: string })[]; hint?: string; required?: boolean };
type Row = Record<string, unknown> & { id: string; active: boolean };

const CONSENT_KINDS: { value: Enums<"consent_kind">; label: string }[] = [
  { value: "privacidad", label: "Aviso de privacidad" }, { value: "hospitalizacion", label: "Hospitalización" }, { value: "anestesia", label: "Anestesia" },
  { value: "cirugia", label: "Cirugía" }, { value: "eutanasia", label: "Eutanasia" }, { value: "otro", label: "Otro" },
];

const TABS: { table: TableName; label: string; adminOnly?: boolean; order: string; columns: string[]; fields: FieldDef[]; note?: string }[] = [
  {
    table: "catalog_medications", label: "Medicamentos", order: "name", columns: ["name", "concentration_mg_ml", "default_unit", "default_route", "min_mg_kg", "max_mg_kg"],
    note: "La concentración y el rango los captura la clínica según sus frascos y protocolos. El rango solo genera una advertencia; nunca bloquea una indicación.",
    fields: [
      { key: "name", label: "Nombre", required: true },
      { key: "concentration_mg_ml", label: "Concentración (mg/ml)", type: "number", hint: "Tal como viene en el frasco." },
      { key: "default_unit", label: "Unidad habitual", type: "select", options: DOSE_UNITS },
      { key: "default_route", label: "Vía habitual", type: "select", options: ROUTES },
      { key: "min_mg_kg", label: "Dosis mínima (mg/kg)", type: "number", hint: "Opcional." },
      { key: "max_mg_kg", label: "Dosis máxima (mg/kg)", type: "number", hint: "Opcional." },
      { key: "notes", label: "Notas", type: "textarea" },
    ],
  },
  { table: "catalog_supplies", label: "Material", adminOnly: true, order: "sort", columns: ["name", "sort"], fields: [{ key: "name", label: "Nombre", required: true }, { key: "sort", label: "Orden en la hoja", type: "number" }] },
  { table: "catalog_cages", label: "Jaulas", adminOnly: true, order: "sort", columns: ["name", "area", "sort"], fields: [{ key: "name", label: "Nombre", required: true }, { key: "area", label: "Área" }, { key: "sort", label: "Orden", type: "number" }] },
  {
    table: "consent_templates", label: "Consentimientos", adminOnly: true, order: "title", columns: ["title", "kind"],
    note: "El tutor firma una copia de este texto en la tablet. Cambiar la plantilla no altera lo ya firmado.",
    fields: [{ key: "title", label: "Título", required: true }, { key: "kind", label: "Tipo", type: "select", options: CONSENT_KINDS, required: true }, { key: "body", label: "Texto", type: "textarea", required: true }],
  },
];
const COLUMN_LABEL: Record<string, string> = { name: "Nombre", concentration_mg_ml: "mg/ml", default_unit: "Unidad", default_route: "Vía", min_mg_kg: "Mín mg/kg", max_mg_kg: "Máx mg/kg", sort: "Orden", area: "Área", title: "Título", kind: "Tipo" };

export default function CatalogsPage() {
  const { me } = useAuth();
  const isAdmin = me?.role === "admin";
  const [tab, setTab] = useState(0);
  const t = TABS[tab]!;
  const canEdit = isAdmin || !t.adminOnly;
  const rows = useQuery({ queryKey: ["catalog", t.table], queryFn: async () => (await q(db().from(t.table).select("*").order(t.order))) as unknown as Row[] });
  const [edit, setEdit] = useState<Row | "new" | null>(null);

  return (
    <>
      <PageHeader title="Catálogos" actions={canEdit ? <Button onClick={() => setEdit("new")}>+ Agregar</Button> : null} />
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((x, i) => (
          <button key={x.table} onClick={() => setTab(i)} aria-pressed={tab === i} className={cx("rounded-full px-4 py-1.5 text-sm font-semibold", tab === i ? "bg-brand text-white" : "bg-surface-alt text-ink")}>
            {x.label}
          </button>
        ))}
      </div>
      {t.note ? <p className="mb-4 max-w-3xl rounded-lg bg-accent-soft px-3 py-2 text-sm">{t.note}</p> : null}
      {rows.isPending ? <Loading /> : (
        <Table head={[...t.columns.map((c) => COLUMN_LABEL[c] ?? c), ""]}>
          {rows.data?.map((r) => (
            <tr key={r.id} className={r.active ? "" : "opacity-50"}>
              {t.columns.map((c, i) => (
                <td key={c} className={i === 0 ? "font-semibold" : ""}>
                  {String(r[c] ?? "—")} {i === 0 && !r.active ? <Badge>Inactivo</Badge> : null}
                </td>
              ))}
              <td className="text-right">{canEdit ? <Button variant="ghost" size="sm" onClick={() => setEdit(r)}>Editar</Button> : null}</td>
            </tr>
          ))}
          {!rows.data?.length ? <tr><td colSpan={t.columns.length + 1} className="text-center text-muted">Catálogo vacío.</td></tr> : null}
        </Table>
      )}
      {edit ? <EditModal key={t.table} table={t.table} fields={t.fields} row={edit === "new" ? null : edit} onClose={() => setEdit(null)} /> : null}
    </>
  );
}

function EditModal({ table, fields, row, onClose }: { table: TableName; fields: FieldDef[]; row: Row | null; onClose: () => void }) {
  const [f, setF] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((d) => [d.key, row?.[d.key] != null ? String(row[d.key]) : ""])));
  const [active, setActive] = useState(row?.active ?? true);
  const save = useAction(
    async () => {
      const data = Object.fromEntries(fields.map((d) => [d.key, f[d.key]!.trim() === "" ? null : d.type === "number" ? Number(f[d.key]) : f[d.key]!.trim()]));
      const payload = { ...data, active } as never;
      if (row) await q(db().from(table).update(payload).eq("id", row.id).select("id"));
      else await q(db().from(table).insert(payload).select("id"));
    },
    { onDone: onClose },
  );
  const missing = fields.some((d) => d.required && !f[d.key]!.trim());
  return (
    <Modal open onClose={onClose} title={row ? "Editar" : "Agregar"} wide={fields.some((d) => d.type === "textarea")}>
      <div className="grid gap-3 md:grid-cols-2">
        {fields.map((d) => {
          const common = { label: d.label, hint: d.hint, value: f[d.key], onChange: (v: string) => setF({ ...f, [d.key]: v }) };
          if (d.type === "textarea") return <TextArea key={d.key} {...common} rows={d.key === "body" ? 10 : 2} wrapClass="md:col-span-2" />;
          if (d.type === "select") return <Select key={d.key} {...common} options={d.options ?? []} placeholder="—" />;
          return <Input key={d.key} {...common} type={d.type === "number" ? "number" : "text"} step="any" />;
        })}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-[var(--mvz-brand)]" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Activo
      </label>
      <div className="mt-4 space-y-3">
        <ErrorNote>{save.error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button busy={save.busy} disabled={missing} onClick={() => save.run(undefined)}>Guardar</Button>
        </div>
      </div>
    </Modal>
  );
}
