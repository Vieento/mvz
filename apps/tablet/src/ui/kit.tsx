import { ActivityIndicator, Modal as RNModal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from "react-native";
import { colors, fontSize, radius, spacing, touchTarget } from "@mvz/ui-tokens";

export { colors, fontSize, radius, spacing, touchTarget };

type TxtProps = { children: React.ReactNode; size?: keyof typeof fontSize; bold?: boolean; muted?: boolean; color?: string; style?: StyleProp<TextStyle>; numberOfLines?: number };
export function Txt({ children, size = "md", bold, muted, color, style, numberOfLines }: TxtProps) {
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontSize: fontSize[size], color: color ?? (muted ? colors.textMuted : colors.text), fontWeight: bold ? "700" : "400" }, style]}>
      {children}
    </Text>
  );
}

type BtnProps = { label: string; onPress: () => void; variant?: "primary" | "secondary" | "ghost" | "danger"; disabled?: boolean; busy?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string };
export function Btn({ label, onPress, variant = "primary", disabled, busy, small, style, accessibilityLabel }: BtnProps) {
  const bg = { primary: colors.brand, secondary: colors.surface, ghost: "transparent", danger: colors.danger }[variant];
  const fg = { primary: colors.onBrand, secondary: colors.text, ghost: colors.brandDark, danger: colors.onBrand }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled || !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, minHeight: small ? 44 : touchTarget, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        variant === "secondary" && { borderWidth: 1, borderColor: colors.border },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontSize: small ? fontSize.md : fontSize.lg, fontWeight: "700" }}>{label}</Text>}
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Badge({ label, bg = colors.surfaceAlt, fg = colors.textMuted }: { label: string; bg?: string; fg?: string }) {
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 4, alignSelf: "flex-start" }}>
      <Text style={{ color: fg, fontSize: fontSize.sm, fontWeight: "700" }}>{label}</Text>
    </View>
  );
}

type FieldProps = Omit<TextInputProps, "onChange" | "onChangeText"> & { label: string; onChange: (v: string) => void; hint?: string; flex?: number };
export function Field({ label, onChange, hint, flex, style, multiline, ...rest }: FieldProps) {
  return (
    <View style={{ flex, minWidth: 140 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        onChangeText={onChange}
        multiline={multiline}
        style={[styles.input, multiline && { minHeight: 96, textAlignVertical: "top", paddingTop: 12 }, style]}
        {...rest}
      />
      {hint ? <Text style={{ color: colors.textMuted, fontSize: fontSize.sm, marginTop: 4 }}>{hint}</Text> : null}
    </View>
  );
}

/** Opciones como botones grandes: más rápido que un menú desplegable con guantes. */
export function Choice<T extends string>({ label, value, options, onChange }: { label?: string; value: T | null; options: readonly { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={o.label}
              onPress={() => onChange(o.value)}
              style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 16, borderRadius: radius.md, borderWidth: 2, borderColor: on ? colors.brand : colors.border, backgroundColor: on ? colors.brandSoft : colors.surface }}
            >
              <Text style={{ fontSize: fontSize.md, fontWeight: on ? "700" : "500", color: on ? colors.brandDark : colors.text }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function ErrorNote({ children }: { children?: string | null }) {
  if (!children) return null;
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: spacing.md }}>
      <Text style={{ color: colors.danger, fontSize: fontSize.md, fontWeight: "600" }}>{children}</Text>
    </View>
  );
}

export function Loading({ label = "Cargando…" }: { label?: string }) {
  return (
    <View style={{ padding: spacing.xxl, alignItems: "center", gap: spacing.md }}>
      <ActivityIndicator color={colors.brand} size="large" />
      <Txt muted>{label}</Txt>
    </View>
  );
}

export function Empty({ title, children }: { title: string; children?: string }) {
  return (
    <View style={{ borderWidth: 2, borderStyle: "dashed", borderColor: colors.border, borderRadius: radius.lg, padding: spacing.xxl, alignItems: "center", gap: spacing.sm }}>
      <Txt size="lg" bold>{title}</Txt>
      {children ? <Txt muted style={{ textAlign: "center", maxWidth: 480 }}>{children}</Txt> : null}
    </View>
  );
}

export function Sheet({ open, onClose, title, children, width = 640 }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; width?: number }) {
  return (
    <RNModal visible={open} transparent animationType="fade" onRequestClose={onClose} supportedOrientations={["landscape", "portrait"]}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { width, maxWidth: "94%" }]}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.md, gap: spacing.md }}>
            <Txt size="xl" bold style={{ flex: 1 }}>{title}</Txt>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} hitSlop={12} style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, backgroundColor: colors.surfaceAlt }}>
              <Text style={{ fontSize: 24, color: colors.textMuted }}>×</Text>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.lg }}>
            {children}
          </ScrollView>
        </View>
      </View>
    </RNModal>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", gap: spacing.md, flexWrap: "wrap" }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  btn: { borderRadius: radius.md, paddingHorizontal: spacing.xl, alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg },
  label: { fontSize: fontSize.sm, fontWeight: "600", color: colors.text, marginBottom: 6 },
  input: { minHeight: touchTarget, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, fontSize: fontSize.lg, color: colors.text, backgroundColor: colors.surface },
  backdrop: { flex: 1, backgroundColor: "rgba(35,48,43,0.45)", alignItems: "center", justifyContent: "center", padding: spacing.lg },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, maxHeight: "92%" },
});
