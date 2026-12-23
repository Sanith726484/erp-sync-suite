import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ErpClientManager, Order, Visit } from '../../api';
import { SalesOrderForm } from '../components/SalesOrderForm';
import { formatDisplayDate } from '../utils/dates';

interface OrderBookingScreenProps {
  currentUser?: string;
}

export const OrderBookingScreen: React.FC<OrderBookingScreenProps> = ({ currentUser }) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);

  // The dealer/customer the salesperson is currently checked in at (null when not checked in)
  const [activeVisit, setActiveVisit] = useState<Visit | null>(null);

  const loadOrders = async () => {
    try {
      const client = ErpClientManager.getClient();
      const [list, active] = await Promise.all([
        client.getOrders(currentUser),
        currentUser ? client.getActiveVisit(currentUser).catch(() => null) : Promise.resolve(null),
      ]);
      setActiveVisit(active);
      setOrders(list);
    } catch (err) {
      console.error('Failed to fetch sales orders:', err);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [currentUser]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadOrders();
    setRefreshing(false);
  };

  // Draft saved: the form stays open for Submit; refresh the list behind it.
  const handleOrderSaved = () => {
    loadOrders();
  };

  const handleOrderSubmitted = (order: Order) => {
    setIsCreateModalVisible(false);
    const total = `${order.currency || 'INR'} ${Number(order.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    Alert.alert('Sales Order Submitted', `${order.id} has been submitted.\nGrand Total: ${total}`);
    loadOrders();
  };

  const filteredOrders = orders.filter(o =>
    (!activeVisit || o.customer === activeVisit.customer) &&
    ((o.id || '').toLowerCase().includes(orderSearchQuery.toLowerCase()) ||
    (o.customerName || o.customer || '').toLowerCase().includes(orderSearchQuery.toLowerCase()))
  );

  const getStatusColor = (status?: string) => {
    switch ((status || '').toLowerCase()) {
      case 'completed':
      case 'to bill':
        return '#10b981';
      case 'to deliver and bill':
      case 'submitted':
        return '#3b82f6';
      case 'draft':
        return '#f59e0b';
      case 'cancelled':
        return '#ef4444';
      default:
        return '#64748b';
    }
  };

  return (
    <View style={styles.screenWrapper}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>{activeVisit ? `Orders · ${activeVisit.customer}` : 'Sales Orders'}</Text>
          <TouchableOpacity style={styles.refreshBtn} onPress={handleRefresh}>
            <Ionicons name="refresh-outline" size={20} color="#10b981" />
          </TouchableOpacity>
        </View>

        {/* Order Search Bar */}
        <View style={styles.searchContainer}>
          <Ionicons name="search-outline" size={18} color="#64748b" style={{ marginRight: 8 }} />
          <TextInput
            placeholder="Search orders by ID or customer..."
            placeholderTextColor="#5a6880"
            value={orderSearchQuery}
            onChangeText={setOrderSearchQuery}
            style={styles.searchInput}
          />
        </View>

        {/* Sales Orders List */}
        {refreshing ? (
          <ActivityIndicator color="#10b981" style={{ marginTop: 30 }} />
        ) : filteredOrders.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="receipt-outline" size={48} color="#334155" />
            <Text style={styles.emptyTitle}>No Sales Orders Found</Text>
            <Text style={styles.emptySubtitle}>Tap the '+' button to book a new Sales Order</Text>
          </View>
        ) : (
          filteredOrders.map((order) => (
            <View key={order.id || Math.random().toString()} style={styles.orderCard}>
              <View style={styles.orderHeader}>
                <Text style={styles.orderId}>{order.id}</Text>
                <View style={[styles.statusBadge, { backgroundColor: getStatusColor(order.status) + '22', borderColor: getStatusColor(order.status) + '55' }]}>
                  <Text style={[styles.statusText, { color: getStatusColor(order.status) }]}>{order.status || 'Draft'}</Text>
                </View>
              </View>

              <Text style={styles.customerName}>{order.customerName || order.customer}</Text>

              <View style={styles.orderFooter}>
                <View style={styles.dateRow}>
                  <Ionicons name="calendar-outline" size={14} color="#64748b" />
                  <Text style={styles.dateText}>{formatDisplayDate(order.transactionDate)}</Text>
                </View>
                <Text style={styles.grandTotalText}>
                  {order.currency || 'INR'} {Number(order.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Floating Action Button '+' */}
      <TouchableOpacity 
        style={styles.fab} 
        onPress={() => setIsCreateModalVisible(true)}
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={30} color="#ffffff" />
      </TouchableOpacity>

      <SalesOrderForm
        visible={isCreateModalVisible}
        lockedCustomer={activeVisit?.customer}
        onClose={() => setIsCreateModalVisible(false)}
        onSaved={handleOrderSaved}
        onSubmitted={handleOrderSubmitted}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screenWrapper: {
    flex: 1,
    backgroundColor: '#05080e',
  },
  container: {
    padding: 16,
    paddingBottom: 90,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#ffffff',
  },
  refreshBtn: {
    padding: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderRadius: 8,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    color: '#ffffff',
    fontSize: 14,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 4,
  },
  orderCard: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  orderId: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  customerName: {
    fontSize: 13.5,
    color: '#94a3b8',
    marginBottom: 12,
  },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 10,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateText: {
    color: '#64748b',
    fontSize: 12,
  },
  grandTotalText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#10b981',
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
});
