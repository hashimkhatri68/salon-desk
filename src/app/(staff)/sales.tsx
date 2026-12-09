import React from 'react';
import { TransactionsView } from '@/components/TransactionsView';
import { useShop } from '@/providers/AuthProvider';

export default function Sales() {
  const { me } = useShop();
  return me.role === 'cashier'
    ? <TransactionsView title="Bills" />
    : <TransactionsView title="My sales" onlyMine />;
}
