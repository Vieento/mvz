"use client";

import { PageHeader } from "@/components/ui";
import { Whiteboard } from "@/components/board";

export default function HospitalPage() {
  return (
    <>
      <PageHeader title="Hospitalización" subtitle="Pizarrón de pacientes hospitalizados. Se actualiza solo." />
      <Whiteboard />
    </>
  );
}
