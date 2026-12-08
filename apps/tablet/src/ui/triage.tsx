import { View } from "react-native";
import { TRIAGE_INFO, type TriageLevel } from "@mvz/core";
import { triageColors } from "@mvz/ui-tokens";
import { Badge, Txt } from "./kit";

export function TriageBadge({ level }: { level: TriageLevel | null }) {
  if (!level) return <Badge label="Sin triage" />;
  const c = triageColors[level];
  return <Badge label={TRIAGE_INFO[level].label} bg={c.bg} fg={c.fg} />;
}

export function Vital({ label, value, unit }: { label: string; value: number | null; unit: string }) {
  return (
    <View style={{ minWidth: 90 }}>
      <Txt size="sm" muted>{label.toUpperCase()}</Txt>
      <Txt bold>{value != null ? `${value} ${unit}` : "—"}</Txt>
    </View>
  );
}
