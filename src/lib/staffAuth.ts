// Must match supabase/functions/staff-admin/index.ts.
// The key is the shop's login_key (fixed forever), not its changeable shop code.
export const staffEmail = (shopCode: string, username: string) =>
  `${username.trim().toLowerCase()}.${shopCode.trim().toLowerCase()}@staff.salon-app.local`;
export const staffPassword = (shopCode: string, pin: string) => `${shopCode.trim().toUpperCase()}-${pin}`;
