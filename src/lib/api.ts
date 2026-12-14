import { supabase, unwrap } from './supabase';
import type {
  AdjustmentRow, AppNotification, CollectionRow, DayClosing, DayTotals, Employee, PaymentRow,
  SaleItemRow, SaleLedgerRow, SalesDayRow, Service,
} from './types';

/** Postgres numerics arrive as strings; convert the money/count fields. */
const num = <T extends object>(row: unknown, keys: (keyof T)[]): T => {
  const out = { ...(row as T) } as Record<keyof T, unknown>;
  for (const k of keys) out[k] = Number((row as Record<keyof T, unknown>)[k] ?? 0);
  return out as T;
};
const LEDGER_NUMS: (keyof SaleLedgerRow)[] = ['gross', 'discount', 'corrections', 'net', 'paid', 'refunded', 'balance_due'];

export async function listServices(includeInactive = false): Promise<Service[]> {
  let q = supabase.from('services').select('id,name,price,active,sort_order').order('sort_order').order('name');
  if (!includeInactive) q = q.eq('active', true);
  const rows = await unwrap(q);
  return (rows ?? []).map((r) => ({ ...r, price: Number(r.price) }));
}

export async function listEmployees(includeInactive = false): Promise<Employee[]> {
  let q = supabase.from('employees').select('*').order('created_at');
  if (!includeInactive) q = q.eq('active', true);
  return ((await unwrap(q)) ?? []) as Employee[];
}

export interface SaleFilters {
  from?: string;
  to?: string;
  employeeId?: string;
  service?: string;
  method?: string;
  status?: string;
  search?: string;
}

export async function listSales(f: SaleFilters, page = 0, pageSize = 40): Promise<SaleLedgerRow[]> {
  let q = supabase.from('sale_ledger').select('*')
    .order('created_at', { ascending: false })
    .range(page * pageSize, page * pageSize + pageSize - 1);
  if (f.from) q = q.gte('business_date', f.from);
  if (f.to) q = q.lte('business_date', f.to);
  if (f.employeeId) q = q.eq('employee_id', f.employeeId);
  if (f.status) q = q.eq('status', f.status);
  if (f.service) q = q.ilike('services', `%${f.service}%`);
  if (f.method) q = q.ilike('methods', `%${f.method}%`);
  if (f.search && /^\d+$/.test(f.search.replace('#', ''))) q = q.eq('ref_no', Number(f.search.replace('#', '')));
  else if (f.search) q = q.or(`services.ilike.%${f.search}%,note.ilike.%${f.search}%`);
  const rows = await unwrap(q);
  return (rows ?? []).map((r) => num<SaleLedgerRow>(r, LEDGER_NUMS));
}

export async function getSale(id: string) {
  const [sale, items, payments, adjustments] = await Promise.all([
    unwrap(supabase.from('sale_ledger').select('*').eq('id', id).maybeSingle()),
    unwrap(supabase.from('sale_items').select('id,service_name,unit_price,quantity,line_total').eq('sale_id', id).order('created_at')),
    unwrap(supabase.from('payments').select('id,kind,method,amount,business_date,received_by,created_at').eq('sale_id', id).order('created_at')),
    unwrap(supabase.from('adjustments').select('id,type,amount_delta,reason,payload,created_by,created_at').eq('sale_id', id).order('created_at')),
  ]);
  return {
    sale: sale ? num<SaleLedgerRow>(sale, LEDGER_NUMS) : null,
    items: (items ?? []).map((i) => num<SaleItemRow>(i, ['unit_price', 'line_total', 'quantity'])),
    payments: (payments ?? []).map((p) => num<PaymentRow>(p, ['amount'])),
    adjustments: (adjustments ?? []).map((a) => num<AdjustmentRow>(a, ['amount_delta'])),
  };
}

export async function salesByDay(from: string, to: string): Promise<SalesDayRow[]> {
  const rows = await unwrap(supabase.rpc('sales_by_day', { p_from: from, p_to: to }));
  return ((rows ?? []) as unknown[]).map((r) =>
    num<SalesDayRow>(r, ['transactions', 'customers', 'services', 'gross', 'discount', 'net', 'cancelled', 'outstanding']));
}

export async function collectionsByDay(from: string, to: string): Promise<CollectionRow[]> {
  const rows = await unwrap(supabase.rpc('collections_by_day', { p_from: from, p_to: to }));
  return ((rows ?? []) as unknown[]).map((r) => num<CollectionRow>(r, ['collected', 'refunded']));
}

export async function servicesByEmployee(from: string, to: string) {
  const rows = await unwrap(supabase.rpc('services_by_employee', { p_from: from, p_to: to }));
  return ((rows ?? []) as { employee_id: string; service_name: string; quantity: number; revenue: number }[])
    .map((r) => ({ ...r, quantity: Number(r.quantity), revenue: Number(r.revenue) }));
}

export async function dayTotals(date: string): Promise<DayTotals> {
  const t = await unwrap(supabase.rpc('day_totals', { p_date: date }));
  const out: Record<string, unknown> = { ...(t as object) };
  for (const [k, v] of Object.entries(out)) if (k !== 'business_date') out[k] = Number(v ?? 0);
  return out as unknown as DayTotals;
}

export async function getClosing(date: string): Promise<DayClosing | null> {
  return (await unwrap(supabase.from('day_closings').select('*').eq('business_date', date).maybeSingle())) as DayClosing | null;
}

export async function listClosings(limit = 30): Promise<DayClosing[]> {
  return ((await unwrap(supabase.from('day_closings').select('*').order('business_date', { ascending: false }).limit(limit))) ?? []) as DayClosing[];
}

export async function closeDay(date: string, openingFloat: number, actualCash: number, notes: string) {
  return unwrap(supabase.rpc('close_day', { p_date: date, p_opening_float: openingFloat, p_actual_cash: actualCash, p_notes: notes }));
}

export async function recordAdjustment(adj: Record<string, unknown>) {
  return unwrap(supabase.rpc('record_adjustment', { p_adj: adj }));
}

export async function upsertService(s: { id?: string | null; name: string; price: number; active: boolean; sort_order?: number | null }) {
  return unwrap(supabase.rpc('upsert_service', {
    p_id: s.id ?? null, p_name: s.name, p_price: s.price, p_active: s.active, p_sort_order: s.sort_order ?? null,
  }));
}

export async function updateBusiness(b: { name: string; currency: string; timezone: string; threshold: number; shopCode?: string }) {
  return unwrap(supabase.rpc('update_business', {
    p_name: b.name, p_currency: b.currency, p_timezone: b.timezone, p_variance_alert_threshold: b.threshold,
    p_shop_code: b.shopCode ?? null,
  }));
}

export async function updateEmployee(id: string, name: string, role: string) {
  return unwrap(supabase.rpc('update_employee', { p_employee: id, p_name: name, p_role: role }));
}

/** Calls the staff-admin edge function (creating logins needs the service key). */
export async function staffAdmin(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('staff-admin', { body });
  if (error) {
    let msg = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') msg = (await ctx.json()).error ?? msg;
    } catch { /* keep generic message */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function listNotifications(limit = 50): Promise<AppNotification[]> {
  return ((await unwrap(supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(limit))) ?? []) as AppNotification[];
}

export async function markNotificationsRead() {
  return unwrap(supabase.rpc('mark_notifications_read'));
}

export async function listAudit(limit = 100) {
  return (await unwrap(supabase.from('audit_log').select('*').order('created_at', { ascending: false }).limit(limit))) as {
    id: number; actor_id: string | null; action: string; entity: string; entity_id: string | null; details: Record<string, unknown>; created_at: string;
  }[];
}

// ---- Salon24/7 platform admin (MHK Digital Solutions only; enforced on the server) ----
export interface AdminShop {
  id: string; name: string; shop_code: string; created_at: string; subscription_status: 'active' | 'suspended';
  paid_until: string | null; grace_days: number; features: Record<string, boolean>; subscription_note: string | null;
  state: 'active' | 'grace' | 'expired' | 'suspended'; owner_email: string | null; staff_count: number; last_sale_at: string | null;
  owner_name: string | null; owner_user_id: string | null; contact_phone: string | null; monthly_fee: number | null; currency: string;
  services_count: number; month_sales: number; month_net: number; last_payment_on: string | null; paid_this_month: number;
  /** on the 7-day free trial (until paid_until) */
  trial: boolean;
}
export interface AdminPayment { id: string; business_id: string; business_name: string; paid_on: string; amount: number; method: 'cash' | 'card' | 'transfer' | 'other'; months: number | null; paid_until: string | null; note: string | null }
export interface AdminStaff { id: string; name: string; role: string; username: string | null; active: boolean; created_at: string }
export interface AdminSignup { user_id: string; email: string; created_at: string; confirmed: boolean; last_sign_in_at: string | null }

export async function adminListShops(): Promise<AdminShop[]> {
  const rows = ((await unwrap(supabase.rpc('admin_list_shops'))) ?? []) as AdminShop[];
  return rows.map((r) => ({
    ...r, staff_count: Number(r.staff_count ?? 0), services_count: Number(r.services_count ?? 0), month_sales: Number(r.month_sales ?? 0),
    month_net: Number(r.month_net ?? 0), paid_this_month: Number(r.paid_this_month ?? 0),
    monthly_fee: r.monthly_fee === null || r.monthly_fee === undefined ? null : Number(r.monthly_fee), currency: r.currency ?? 'QAR',
  }));
}

/** Admin: give a salon a new shop code in the standard format (country + 4 digits). Staff keep their username and PIN. */
export async function adminAssignShopCode(businessId: string, country?: string | null): Promise<string> {
  return unwrap(supabase.rpc('admin_assign_shop_code', { p_business: businessId, p_country: country ?? null })) as Promise<string>;
}

export async function adminSetShopInfo(businessId: string, monthlyFee: number | null, phone: string | null) {
  return unwrap(supabase.rpc('admin_set_shop_info', { p_business: businessId, p_monthly_fee: monthlyFee, p_phone: phone }));
}

export async function adminRecordPayment(input: { businessId: string; paidOn: string; amount: number; method: AdminPayment['method']; months: number; note: string | null }) {
  return unwrap(supabase.rpc('admin_record_payment', {
    p_business: input.businessId, p_paid_on: input.paidOn, p_amount: input.amount, p_method: input.method, p_months: input.months, p_note: input.note,
  }));
}

export async function adminDeletePayment(id: string) {
  return unwrap(supabase.rpc('admin_delete_payment', { p_payment: id }));
}

export async function adminListPayments(opts: { businessId?: string; from?: string; to?: string } = {}): Promise<AdminPayment[]> {
  const rows = ((await unwrap(supabase.rpc('admin_list_payments', { p_business: opts.businessId ?? null, p_from: opts.from ?? null, p_to: opts.to ?? null }))) ?? []) as AdminPayment[];
  return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
}

export async function adminShopStaff(businessId: string): Promise<AdminStaff[]> {
  return ((await unwrap(supabase.rpc('admin_shop_staff', { p_business: businessId }))) ?? []) as AdminStaff[];
}

export async function adminUnfinishedSignups(): Promise<AdminSignup[]> {
  return ((await unwrap(supabase.rpc('admin_unfinished_signups'))) ?? []) as AdminSignup[];
}

/** Owner: the salon's contact number for Salon24/7 support. */
export async function setBusinessPhone(businessId: string, phone: string) {
  return unwrap(supabase.rpc('set_business_phone', { p_business: businessId, p_phone: phone }));
}

export async function adminSetSubscription(input: {
  businessId: string; status: 'active' | 'suspended'; paidUntil: string | null; graceDays: number; features: Record<string, boolean>; note: string | null;
}) {
  return unwrap(supabase.rpc('admin_set_subscription', {
    p_business: input.businessId, p_status: input.status, p_paid_until: input.paidUntil,
    p_grace_days: input.graceDays, p_features: input.features, p_note: input.note,
  }));
}

/** Platform admin: a salon's services, and loading a price list into it (price list setup service). */
export async function adminListServices(businessId: string): Promise<Service[]> {
  const rows = ((await unwrap(supabase.rpc('admin_list_services', { p_business: businessId }))) ?? []) as Service[];
  return rows.map((r) => ({ ...r, price: Number(r.price) }));
}

export async function adminSaveServices(businessId: string, items: { id: string | null; name: string; price: number }[]): Promise<number> {
  return Number(await unwrap(supabase.rpc('admin_save_services', { p_business: businessId, p_items: items })));
}

/** Platform admins (people who can open the admin panel). */
export interface AdminUser { user_id: string; email: string | null; added_at: string; is_me: boolean }
export async function adminListAdmins(): Promise<AdminUser[]> {
  return ((await unwrap(supabase.rpc('admin_list_admins'))) ?? []) as AdminUser[];
}
export async function adminAddAdmin(email: string): Promise<void> {
  await unwrap(supabase.rpc('admin_add_admin', { p_email: email.trim() }));
}
export async function adminRemoveAdmin(userId: string): Promise<void> {
  await unwrap(supabase.rpc('admin_remove_admin', { p_user: userId }));
}

export type PlatformEvent = {
  id: number; kind: 'install' | 'signup' | 'salon'; created_at: string; emailed: boolean;
  info: { email?: string; owner?: string; phone?: string; salon?: string; shop_code?: string; country?: string; platform?: string; version?: string };
};
/** Platform admin: installs, sign-ups and new salons, newest first. */
export async function adminListEvents(kind?: PlatformEvent['kind'] | null): Promise<PlatformEvent[]> {
  return ((await unwrap(supabase.rpc('admin_list_events', { p_kind: kind ?? null, p_limit: 300 }))) ?? []) as PlatformEvent[];
}
