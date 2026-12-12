import { Platform } from 'react-native';

export const colors = {
  bg: '#FAF8F3',
  card: '#FFFFFF',
  ink: '#0F172A',
  inkSoft: '#475569',
  muted: '#94A3B8',
  line: '#E8E3D6',
  primary: '#0A1E52',      // navy (matches logo)
  primarySoft: '#E3E8F0',
  gold: '#D4A53C',
  goldSoft: '#F6EED5',
  goldDeep: '#8C6D0F',     // gold dark enough for text on white
  pink: '#DB2777',
  orange: '#EA580C',
  blue: '#2563EB',
  cyan: '#0891B2',
  indigo: '#4F46E5',
  rose: '#E11D48',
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

/** Each metric keeps one colour everywhere it appears (keyed by its icon). */
/** Metric tiles share the brand look: navy badge with a gold icon. */
/** Accent colour per icon, so stat tiles and list rows each get their own colour next to the navy and gold. */
export const metricColor: Record<string, string> = {
  'cash-outline': '#059669',            // emerald
  'card-outline': '#2563EB',            // blue
  'phone-portrait-outline': '#7C3AED',  // violet
  'wallet-outline': '#0D9488',          // teal
  'people-outline': '#DB2777',          // pink
  'receipt-outline': '#EA580C',         // orange
  'analytics-outline': '#0891B2',       // cyan
  'trending-up': '#0A1E52',             // navy
  'cut-outline': '#B8891F',             // gold
  'pricetags-outline': '#E11D48',       // rose
  'pricetag-outline': '#E11D48',
  'return-down-back-outline': '#DC2626',
  'close-circle-outline': '#DC2626',
  'time-outline': '#D97706',            // amber
  'notifications-outline': '#D97706',
  'shield-checkmark-outline': '#059669',
  'add-circle-outline': '#2563EB',
  'swap-horizontal-outline': '#4F46E5', // indigo
  'lock-closed-outline': '#4F46E5',
  'person-add-outline': '#DB2777',
  'key-outline': '#B8891F',
};


/** Hex colour with alpha (0-1). */
export const tint = (hex: string, a: number) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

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
