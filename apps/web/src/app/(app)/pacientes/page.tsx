"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { searchPatients } from "@mvz/db";
import { db } from "@/lib/db";
import { age } from "@/lib/format";
import { Badge, Empty, Input, PageHeader, Table } from "@/components/ui";

export default function PatientsPage() {
  const [term, setTerm] = useState("");
  const results = useQuery({ queryKey: ["search-patients", term], queryFn: () => searchPatients(db(), term), enabled: term.trim().length >= 2 });
  return (
    <>
      <PageHeader title="Expedientes" subtitle="Busca por nombre de la mascota, del tutor o por teléfono." />
      <Input label="Buscar" autoFocus value={term} onChange={setTerm} wrapClass="mb-5 max-w-md" placeholder="Al menos 2 letras" />
      {results.data?.length ? (
        <Table head={["Paciente", "Especie y raza", "Edad", "Tutor", "Teléfono"]}>
          {results.data.map((p) => (
            <tr key={p.id} className="hover:bg-surface-alt">
              <td className="font-semibold">
                <Link href={`/pacientes/${p.id}`} className="text-brand-dark hover:underline">
                  {p.name}
                </Link>{" "}
                {p.deceased ? <Badge>Fallecido</Badge> : null}
              </td>
              <td>{[p.species, p.breed].filter(Boolean).join(" · ")}</td>
              <td>{age(p.birth_date) || "—"}</td>
              <td>{p.owner.full_name}</td>
              <td>{p.owner.phone}</td>
            </tr>
          ))}
        </Table>
      ) : term.trim().length >= 2 && results.isSuccess ? (
        <Empty title="Sin coincidencias">Los pacientes nuevos se dan de alta desde Recepción al registrar su llegada.</Empty>
      ) : (
        <Empty title="Escribe para buscar" />
      )}
    </>
  );
}
