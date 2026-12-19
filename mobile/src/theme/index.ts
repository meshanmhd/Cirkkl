export const colors = {
  background: "#F7F7F8",
  surface: "#FFFFFF",
  surfaceMuted: "#F5F5F7",
  accent: "#cfe467",
  accentDark: "#b8cf4a",
  accentSoft: "rgba(207, 228, 103, 0.22)",
  primary: "#111111",
  text: "#111111",
  textSecondary: "#6E6E73",
  textMuted: "#8E8E93",
  border: "#E5E5EA",
  borderHover: "#C7C7CC",
  success: "#16A34A",
  successLight: "#ECFDF5",
  warning: "#D97706",
  warningLight: "#FFFBEB",
  danger: "#DC2626",
  dangerLight: "#FEF2F2",
  white: "#FFFFFF",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 20,
  xl: 24,
  full: 9999,
} as const;

export const typography = {
  h1: {
    fontSize: 30,
    fontWeight: "800" as const,
    lineHeight: 35,
    letterSpacing: -0.6,
    color: colors.text,
  },
  h2: {
    fontSize: 22,
    fontWeight: "700" as const,
    lineHeight: 28,
    letterSpacing: -0.3,
    color: colors.text,
  },
  h3: {
    fontSize: 16,
    fontWeight: "700" as const,
    lineHeight: 22,
    color: colors.text,
  },
  body: {
    fontSize: 15,
    fontWeight: "400" as const,
    lineHeight: 22,
    color: colors.text,
  },
  bodyBold: {
    fontSize: 15,
    fontWeight: "600" as const,
    lineHeight: 22,
    color: colors.text,
  },
  caption: {
    fontSize: 13,
    fontWeight: "500" as const,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  label: {
    fontSize: 11,
    fontWeight: "600" as const,
    lineHeight: 15,
    color: colors.textSecondary,
  },
} as const;
