import { Platform } from 'react-native';

export const colors = {
  bg: '#F4F6FA',
  card: '#FFFFFF',
  ink: '#0F172A',
  inkSoft: '#475569',
  muted: '#94A3B8',
  line: '#E2E8F0',
  primary: '#1E3A8A',      // deep navy
  primarySoft: '#E0E7FF',
  accent: '#0D9488',       // teal for money in
  accentSoft: '#CCFBF1',
  warn: '#B45309',
  warnSoft: '#FEF3C7',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  success: '#15803D',
  successSoft: '#DCFCE7',
};

/**
 * Categorical chart palette (validated order: adjacent pairs stay apart for
 * colour-blind readers). Assign in this fixed order by entity, never by rank.
 * Several slots sit under 3:1 on white, so charts always carry text labels.
 */
export const chartColors = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const chartNeutral = '#B8C2D0'; // comparison period (e.g. last week)

export const methodColor: Record<string, string> = {
  cash: chartColors[0],
  card: chartColors[1],
  bank_transfer: chartColors[2],
  digital_wallet: chartColors[3],
  other: chartColors[4],
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 22 };
export const space = (n: number) => n * 4;

export const font = {
  family: Platform.select({ ios: 'System', default: undefined }),
  h1: 26,
  h2: 20,
  h3: 17,
  body: 16,
  small: 13,
  tiny: 11,
};

export const shadow = Platform.select({
  ios: { shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  default: { elevation: 2 },
});

export const statusStyle: Record<string, { fg: string; bg: string; label: string }> = {
  paid: { fg: colors.success, bg: colors.successSoft, label: 'Paid' },
  partial: { fg: colors.warn, bg: colors.warnSoft, label: 'Part paid' },
  unpaid: { fg: colors.warn, bg: colors.warnSoft, label: 'Unpaid' },
  refunded: { fg: colors.inkSoft, bg: colors.line, label: 'Refunded' },
  cancelled: { fg: colors.danger, bg: colors.dangerSoft, label: 'Cancelled' },
  pending: { fg: colors.primary, bg: colors.primarySoft, label: 'Syncing' },
};
