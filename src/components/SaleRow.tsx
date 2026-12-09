import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { timeOf, shortDate } from '@/lib/dates';
import type { SaleLedgerRow } from '@/lib/types';
import { colors } from '@/theme';
import { Body, Muted, Row, StatusPill } from './ui';
import { Pressable } from 'react-native';

export function SaleRow({ sale, employeeName, money, showDate, timezone }: {
  sale: SaleLedgerRow; employeeName?: string; money: (v: number) => string; showDate?: boolean; timezone?: string;
}) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/sale/[id]', params: { id: sale.id } })}
      style={({ pressed }) => ({ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line, opacity: pressed ? 0.7 : 1 })}
    >
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1, marginRight: 8 }}>
          <Row gap={6}>
            <Body style={{ fontWeight: '700' }}>#{sale.ref_no}</Body>
            <Muted>
              {showDate ? `${shortDate(sale.business_date)} · ` : ''}{timeOf(sale.created_at, timezone)}
              {employeeName ? ` · ${employeeName}` : ''}
            </Muted>
          </Row>
          <Muted numberOfLines={1} style={{ marginTop: 2 }}>{sale.services || 'Service'}</Muted>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Body style={{ fontWeight: '800', textDecorationLine: sale.cancelled ? 'line-through' : 'none' }}>
            {money(sale.cancelled ? sale.gross - sale.discount : sale.net)}
          </Body>
          <StatusPill status={sale.status} />
        </View>
      </Row>
    </Pressable>
  );
}
