"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { NewVisitModal } from "@/components/intake";
import { Queue } from "@/components/queue";
import { Button, PageHeader } from "@/components/ui";

export default function ReceptionPage() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PageHeader
        title="Recepción"
        subtitle="Sala de espera ordenada por urgencia y hora de llegada."
        actions={<Button onClick={() => setOpen(true)}>+ Registrar llegada</Button>}
      />
      <Queue />
      {open ? <NewVisitModal onClose={() => setOpen(false)} onCreated={(id) => {
            setOpen(false);
            router.push(`/visitas/${id}`);
          }} /> : null}
    </>
  );
}
