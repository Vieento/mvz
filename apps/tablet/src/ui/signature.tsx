import { useRef, useState } from "react";
import { PanResponder, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Btn, Txt, colors, radius, spacing } from "./kit";

const W = 640;
const H = 220;

/** Recuadro para firmar con el dedo. Devuelve la firma como SVG (texto), o null si está vacía. */
export function SignaturePad({ onChange }: { onChange: (svg: string | null) => void }) {
  const [paths, setPaths] = useState<string[]>([]);
  const current = useRef("");
  const [, force] = useState(0);

  const emit = (list: string[]) => {
    onChange(
      list.length
        ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${list.map((d) => `<path d="${d}" fill="none" stroke="#111" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}</svg>`
        : null,
    );
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        current.current = `M${e.nativeEvent.locationX.toFixed(1)} ${e.nativeEvent.locationY.toFixed(1)}`;
        force((n) => n + 1);
      },
      onPanResponderMove: (e) => {
        current.current += ` L${e.nativeEvent.locationX.toFixed(1)} ${e.nativeEvent.locationY.toFixed(1)}`;
        force((n) => n + 1);
      },
      onPanResponderRelease: () => {
        const d = current.current;
        current.current = "";
        if (!d.includes("L")) return force((n) => n + 1);
        setPaths((prev) => {
          const next = [...prev, d];
          emit(next);
          return next;
        });
      },
    }),
  ).current;

  return (
    <View style={{ gap: spacing.sm }}>
      <View
        accessibilityLabel="Recuadro de firma"
        {...pan.panHandlers}
        style={{ width: W, maxWidth: "100%", height: H, borderWidth: 2, borderColor: colors.border, borderRadius: radius.md, backgroundColor: "#fff", overflow: "hidden" }}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} pointerEvents="none">
          {[...paths, current.current].filter(Boolean).map((d, i) => (
            <Path key={i} d={d} fill="none" stroke="#111" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </Svg>
        {!paths.length && !current.current ? (
          <View pointerEvents="none" style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" }}>
            <Txt muted>Firme aquí con el dedo</Txt>
          </View>
        ) : null}
      </View>
      <Btn label="Borrar firma" variant="ghost" small disabled={!paths.length} onPress={() => { setPaths([]); emit([]); }} style={{ alignSelf: "flex-start" }} />
    </View>
  );
}
