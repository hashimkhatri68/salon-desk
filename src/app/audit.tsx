import React from 'react';
import { Body, Card, Loading, Muted, Screen } from '@/components/ui';
import { useEmployees } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { listAudit } from '@/lib/api';
import { colors, space } from '@/theme';

const LABEL: Record<string, string> = {
  'business.create': 'Shop created', 'business.update': 'Shop settings changed',
  'service.create': 'Service added', 'service.update': 'Service or price changed',
  'employee.create': 'Employee added', 'employee.update': 'Employee changed',
  'employee.activate': 'Employee reactivated', 'employee.deactivate': 'Employee deactivated', 'employee.reset_pin': 'PIN reset',
  'sale.create': 'Sale recorded', 'payment.create': 'Payment recorded',
  'adjustment.refund': 'Refund', 'adjustment.cancel': 'Sale cancelled', 'adjustment.correction': 'Amount corrected',
  'adjustment.reassign': 'Sale moved to another employee', 'day.close': 'Day closed',
};

function summary(details: Record<string, unknown>) {
  const parts: string[] = [];
  if (details.ref_no) parts.push(`#${details.ref_no}`);
  if (details.name) parts.push(String(details.name));
  if (details.old_price !== undefined && details.old_price !== null && details.price !== undefined) parts.push(`price ${details.old_price} → ${details.price}`);
  if (details.amount !== undefined) parts.push(`amount ${details.amount}`);
  if (details.variance !== undefined) parts.push(`variance ${details.variance}`);
  if (details.reason) parts.push(`"${details.reason}"`);
  return parts.join(' · ');
}

/** Owner: read-only, append-only log of every change. */
export default function Audit() {
  const emp = useEmployees();
  const q = useQuery(() => listAudit(200), []);
  return (
    <Screen edges={[]} onRefresh={q.refresh} refreshing={q.refreshing}>
      <Muted style={{ marginBottom: space(3) }}>This log cannot be edited or deleted by anyone, including the owner.</Muted>
      {q.loading && !q.data ? <Loading /> : (
        <Card style={{ paddingVertical: 0 }}>
          {(q.data ?? []).map((a) => (
            <Card key={a.id} style={{ paddingHorizontal: 0, borderBottomWidth: 1, borderBottomColor: colors.line, borderRadius: 0, shadowOpacity: 0, elevation: 0 }}>
              <Body style={{ fontWeight: '700' }}>{LABEL[a.action] ?? a.action}</Body>
              <Muted>{emp.name(a.actor_id)} · {new Date(a.created_at).toLocaleString()}</Muted>
              {summary(a.details) ? <Muted>{summary(a.details)}</Muted> : null}
            </Card>
          ))}
        </Card>
      )}
    </Screen>
  );
}
