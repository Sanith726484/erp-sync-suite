import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomerCreditStatus } from '../../api';

// Mirrors the Sales Order credit banner in ERPNext (dhanacrop_erp/public/js/sales_order.js):
// shown only when this order would take the customer past its Credit Limit or Overdue Limit.
// The order can still be saved as a draft; submission is blocked server-side unless the user
// holds the Accounts Settings override role.

export const isCreditSubmitBlocked = (status: CustomerCreditStatus | null): boolean =>
  !!status &&
  ((status.creditExceeded && !status.canOverrideCredit) || (status.overdueExceeded && !status.canOverrideOverdue));

const formatMoney = (value: number, currency: string) => {
  const amount = value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === 'INR' ? `₹ ${amount}` : `${currency} ${amount}`;
};

interface CreditLimitBannerProps {
  customerName: string;
  status: CustomerCreditStatus | null;
}

export const CreditLimitBanner: React.FC<CreditLimitBannerProps> = ({ customerName, status }) => {
  if (!status || (!status.creditExceeded && !status.overdueExceeded)) return null;

  const money = (value: number) => formatMoney(value, status.currency);
  const blocked = isCreditSubmitBlocked(status);
  const tone = blocked ? palette.danger : palette.warning;

  return (
    <View style={[styles.banner, { borderColor: tone.border, backgroundColor: tone.bg }]}>
      <View style={styles.titleRow}>
        <Ionicons name={blocked ? 'alert-circle' : 'warning'} size={18} color={tone.text} style={{ marginRight: 6 }} />
        <Text style={[styles.title, { color: tone.text }]}>Customer {customerName} has crossed its limit</Text>
      </View>

      {status.creditExceeded && (
        <View style={styles.limitBlock}>
          <View style={styles.limitHeader}>
            <Text style={styles.limitName}>Credit Limit</Text>
            <Text style={styles.limitValue}>{money(status.creditLimit)}</Text>
          </View>
          <Text style={styles.detail}>
            Outstanding {money(status.outstanding)} + This Order {money(status.orderAmount)} ={' '}
            <Text style={styles.bold}>{money(status.projectedOutstanding)}</Text>
          </Text>
          <Text style={styles.exceeded}>
            Exceeded by {money(status.projectedOutstanding - status.creditLimit)}
          </Text>
        </View>
      )}

      {status.overdueExceeded && (
        <View style={styles.limitBlock}>
          <View style={styles.limitHeader}>
            <Text style={styles.limitName}>Overdue Limit</Text>
            <Text style={styles.limitValue}>{money(status.overdueLimit)}</Text>
          </View>
          <Text style={styles.detail}>
            Overdue Amount <Text style={styles.bold}>{money(status.overdueAmount)}</Text>
          </Text>
          <Text style={styles.exceeded}>Exceeded by {money(status.overdueAmount - status.overdueLimit)}</Text>
        </View>
      )}

      <Text style={[styles.footer, { color: tone.text }]}>
        {blocked
          ? 'This order can be saved as a draft but cannot be submitted until the limit is increased or dues are cleared.'
          : 'You hold an override role, so you can still submit this order.'}
      </Text>
    </View>
  );
};

const palette = {
  danger: { bg: 'rgba(239, 68, 68, 0.10)', border: '#7f1d1d', text: '#fca5a5' },
  warning: { bg: 'rgba(245, 158, 11, 0.10)', border: '#78350f', text: '#fcd34d' },
};

const styles = StyleSheet.create({
  banner: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  title: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
  },
  limitBlock: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.15)',
    paddingVertical: 8,
  },
  limitHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  limitName: {
    color: '#e2e8f0',
    fontWeight: '700',
    fontSize: 13,
  },
  limitValue: {
    color: '#e2e8f0',
    fontSize: 13,
  },
  detail: {
    color: '#cbd5e1',
    fontSize: 12.5,
    lineHeight: 18,
  },
  bold: {
    fontWeight: '700',
    color: '#f8fafc',
  },
  exceeded: {
    color: '#f87171',
    fontWeight: '700',
    fontSize: 12.5,
    marginTop: 2,
  },
  footer: {
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 6,
  },
});
