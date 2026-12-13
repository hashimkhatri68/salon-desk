export type Role = 'owner' | 'cashier' | 'barber';
export type PaymentMethod = 'cash' | 'card' | 'bank_transfer' | 'digital_wallet' | 'other';
export type SaleStatus = 'unpaid' | 'partial' | 'paid' | 'refunded' | 'cancelled';
export type AdjustmentType = 'cancel' | 'refund' | 'correction' | 'reassign';

export interface Business {
  id: string;
  name: string;
  shop_code: string;
  /** ISO country code (QA, AE, SA, ...): the start of the shop code. */
  country?: string | null;
  logo_url?: string | null;
  contact_phone?: string | null;
  currency: string;
  timezone: string;
  variance_alert_threshold: number;
}

export interface Employee {
  id: string;
  business_id: string;
  user_id: string | null;
  name: string;
  username: string | null;
  role: Role;
  active: boolean;
  created_at: string;
}

export interface Service {
  id: string;
  name: string;
  price: number;
  active: boolean;
  sort_order: number;
}

/** One row of the sale_ledger view: the server's computed numbers for a sale. */
export interface SaleLedgerRow {
  id: string;
  ref_no: number;
  business_date: string;
  created_at: string;
  after_close: boolean;
  employee_id: string;
  created_by: string;
  customer_count: number;
  note: string | null;
  services: string;
  service_count: number;
  gross: number;
  discount: number;
  corrections: number;
  net: number;
  paid: number;
  refunded: number;
  methods: string;
  cancelled: boolean;
  adjustment_count: number;
  balance_due: number;
  status: SaleStatus;
}

export interface SaleItemRow {
  id: string;
  service_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface PaymentRow {
  id: string;
  kind: 'payment' | 'refund';
  method: PaymentMethod;
  amount: number;
  business_date: string;
  received_by: string;
  created_at: string;
}

export interface AdjustmentRow {
  id: string;
  type: AdjustmentType;
  amount_delta: number;
  reason: string;
  payload: Record<string, unknown>;
  created_by: string;
  created_at: string;
}

export interface SalesDayRow {
  business_date: string;
  employee_id: string;
  transactions: number;
  customers: number;
  services: number;
  gross: number;
  discount: number;
  net: number;
  cancelled: number;
  outstanding: number;
}

export interface CollectionRow {
  business_date: string;
  method: PaymentMethod;
  collected: number;
  refunded: number;
}

export interface DayTotals {
  business_date: string;
  transactions: number;
  customers: number;
  gross_sales: number;
  discounts: number;
  corrections: number;
  cancelled_count: number;
  cancelled_value: number;
  refunds: number;
  net_sales: number;
  cash_collected: number;
  cash_in: number;
  cash_refunded: number;
  card_collected: number;
  digital_collected: number;
  other_collected: number;
  total_collected: number;
  refunds_paid: number;
  outstanding: number;
  late_entries: number;
}

export interface DayClosing {
  id: string;
  business_date: string;
  opening_float: number;
  expected_cash: number;
  actual_cash: number;
  variance: number;
  totals: DayTotals;
  notes: string | null;
  closed_by: string;
  closed_at: string;
}

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  ref_id: string | null;
  read_at: string | null;
  created_at: string;
}

export const PAYMENT_METHODS: { key: PaymentMethod; label: string; icon: string }[] = [
  { key: 'cash', label: 'Cash', icon: 'cash-outline' },
  { key: 'card', label: 'Card', icon: 'card-outline' },
  { key: 'bank_transfer', label: 'Bank transfer', icon: 'business-outline' },
  { key: 'digital_wallet', label: 'Wallet', icon: 'phone-portrait-outline' },
  { key: 'other', label: 'Other', icon: 'ellipsis-horizontal-circle-outline' },
];

export const methodLabel = (m: PaymentMethod | string) =>
  PAYMENT_METHODS.find((p) => p.key === m)?.label ?? m;

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  cashier: 'Cashier',
  barber: 'Stylist / Barber',
};
