/** Paleta cálida y tranquila: verde salvia como marca, fondo crema, estados claros para leer de lejos. */
export const colors = {
  bg: "#FAF7F2",
  surface: "#FFFFFF",
  surfaceAlt: "#F3EEE6",
  border: "#E4DCCF",
  text: "#23302B",
  textMuted: "#66736D",
  brand: "#2F7D6B",
  brandDark: "#1F5B4D",
  brandSoft: "#DCEFE9",
  accent: "#E8A23D",
  accentSoft: "#FCEFD8",
  danger: "#C8402F",
  dangerSoft: "#FBE3DF",
  warning: "#C77A0A",
  warningSoft: "#FDF0D5",
  success: "#2E8B57",
  successSoft: "#DFF3E7",
  info: "#3B6FB5",
  infoSoft: "#E1ECF9",
  onBrand: "#FFFFFF",
} as const;

/** Colores de triage: mismos nombres que usa el personal. */
export const triageColors = {
  rojo: { bg: "#C8402F", fg: "#FFFFFF" },
  naranja: { bg: "#E07B1F", fg: "#FFFFFF" },
  amarillo: { bg: "#F2C230", fg: "#23302B" },
  verde: { bg: "#2E8B57", fg: "#FFFFFF" },
} as const;

/** Estado de una tarea en el pizarrón y en la cuadrícula. */
export const urgencyColors = {
  hecha: { bg: colors.successSoft, fg: colors.success },
  atrasada: { bg: colors.dangerSoft, fg: colors.danger },
  ahora: { bg: colors.accentSoft, fg: colors.warning },
  proxima: { bg: colors.infoSoft, fg: colors.info },
  futura: { bg: colors.surfaceAlt, fg: colors.textMuted },
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 18, pill: 999 } as const;
export const fontSize = { sm: 14, md: 16, lg: 18, xl: 22, xxl: 28, display: 36 } as const;

/** Mínimo táctil en tablet: se usa con guantes y con prisa. */
export const touchTarget = 56;
