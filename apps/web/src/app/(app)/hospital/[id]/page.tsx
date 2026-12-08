"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { DaySheetView } from "@/components/sheet";

export default function SheetPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <>
      <Link href="/hospital" className="no-print mb-3 inline-block text-sm font-semibold text-brand-dark hover:underline">
        ← Pizarrón
      </Link>
      <DaySheetView hospitalizationId={id} />
    </>
  );
}
