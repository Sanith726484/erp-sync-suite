import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, ActivityIndicator, Alert, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ErpClientManager, LeaveApplication, LeaveBalance, Holiday } from '../../api';
import { LeaveApplicationForm } from '../components/LeaveApplicationForm';
import { formatDisplayDate, todayISO } from '../utils/dates';

interface LeavesScreenProps {
  currentUser: string;
}

const RECENT_LIMIT = 5;
const HOLIDAY_LIMIT = 5;

const STATUS_COLORS: Record<string, string> = {
  Open: '#f59e0b',
  Approved: '#10b981',
  Rejected: '#ef4444',
  Cancelled: '#64748b',
};

const formatDays = (days: number): string => `${days} ${days === 1 ? 'day' : 'days'}`;

const formatDateRange = (from: string, to: string): string =>
  from === to ? formatDisplayDate(from) : `${formatDisplayDate(from, false)} – ${formatDisplayDate(to)}`;

export const LeavesScreen: React.FC<LeavesScreenProps> = ({ currentUser }) => {
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAllApplications, setShowAllApplications] = useState(false);
  const [isFormVisible, setIsFormVisible] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const client = ErpClientManager.getClient();
      const [balanceList, applicationList, holidayList] = await Promise.all([
        client.getLeaveBalances(currentUser),
        client.getLeaveApplications(currentUser),
        client.getHolidays(currentUser),
      ]);
      setBalances(balanceList);
      setApplications(applicationList);
      setHolidays(holidayList);
    } catch (err) {
      console.error('Failed to load leave data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [currentUser]);

  const handleCreated = (created: LeaveApplication) => {
    setIsFormVisible(false);
    Alert.alert('Leave Requested', `Leave application ${created.id || ''} has been sent for approval.`);
    void loadData();
  };

  const visibleApplications = showAllApplications ? applications : applications.slice(0, RECENT_LIMIT);
  const today = todayISO();
  const upcomingHolidays = holidays.filter(h => h.date >= today).slice(0, HOLIDAY_LIMIT);

  return (
    <View style={styles.screenWrapper}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} tintColor="#10b981" />}
      >
        {/* Leave Balance */}
        <Text style={styles.sectionTitle}>Leave Balance</Text>
        {loading && balances.length === 0 ? (
          <ActivityIndicator color="#10b981" style={{ marginVertical: 20 }} />
        ) : balances.length === 0 ? (
          <Text style={styles.emptyText}>You have no leaves allocated</Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.balanceRow}>
            {balances.map(balance => {
              const remainingRatio = balance.allocatedLeaves > 0
                ? Math.min(1, Math.max(0, balance.balanceLeaves / balance.allocatedLeaves))
                : 0;
              return (
                <View key={balance.leaveType} style={styles.balanceCard}>
                  <Text style={styles.balanceType} numberOfLines={1}>{balance.leaveType}</Text>
                  <Text style={styles.balanceValue}>
                    {balance.balanceLeaves}
                    <Text style={styles.balanceAllocated}> / {balance.allocatedLeaves}</Text>
                  </Text>
                  <View style={styles.balanceTrack}>
                    <View style={[styles.balanceFill, { width: `${remainingRatio * 100}%` }]} />
                  </View>
                  <Text style={styles.balanceCaption}>days left</Text>
                </View>
              );
            })}
          </ScrollView>
        )}

        <TouchableOpacity style={styles.requestBtn} onPress={() => setIsFormVisible(true)}>
          <Ionicons name="add-circle-outline" size={18} color="#ffffff" style={{ marginRight: 6 }} />
          <Text style={styles.requestBtnText}>Request a Leave</Text>
        </TouchableOpacity>

        {/* Recent Leaves */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Recent Leaves</Text>
          {applications.length > RECENT_LIMIT && (
            <TouchableOpacity onPress={() => setShowAllApplications(prev => !prev)}>
              <Text style={styles.linkText}>{showAllApplications ? 'Show Less' : 'View All'}</Text>
            </TouchableOpacity>
          )}
        </View>

        {loading && applications.length === 0 ? (
          <ActivityIndicator color="#10b981" style={{ marginVertical: 20 }} />
        ) : applications.length === 0 ? (
          <Text style={styles.emptyText}>You have no requests</Text>
        ) : (
          visibleApplications.map(application => {
            const status = application.status || 'Open';
            const color = STATUS_COLORS[status] || '#94a3b8';
            return (
              <View key={application.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>{application.leaveType}</Text>
                  <View style={[styles.statusBadge, { borderColor: color, backgroundColor: `${color}1a` }]}>
                    <Text style={[styles.statusText, { color }]}>{status}</Text>
                  </View>
                </View>
                {application.description ? (
                  <Text style={styles.cardDescription} numberOfLines={2}>{application.description}</Text>
                ) : null}
                <View style={styles.cardFooter}>
                  <View style={styles.dateRow}>
                    <Ionicons name="calendar-outline" size={12} color="#64748b" />
                    <Text style={styles.dateText}>{formatDateRange(application.fromDate, application.toDate)}</Text>
                  </View>
                  {application.totalLeaveDays !== undefined && (
                    <Text style={styles.daysText}>
                      {formatDays(application.totalLeaveDays)}{application.halfDay ? ' (half day)' : ''}
                    </Text>
                  )}
                </View>
              </View>
            );
          })
        )}

        {/* Upcoming Holidays */}
        <Text style={[styles.sectionTitle, { marginTop: 12 }]}>Upcoming Holidays</Text>
        {upcomingHolidays.length === 0 ? (
          <Text style={styles.emptyText}>You have no upcoming holidays</Text>
        ) : (
          <View style={styles.holidayList}>
            {upcomingHolidays.map((holiday, idx) => (
              <View
                key={`${holiday.date}-${idx}`}
                style={[styles.holidayRow, idx === upcomingHolidays.length - 1 && { borderBottomWidth: 0 }]}
              >
                <View style={styles.holidayDateBadge}>
                  <Text style={styles.holidayDay}>{new Date(`${holiday.date}T00:00:00`).getDate()}</Text>
                  <Text style={styles.holidayMonth}>
                    {new Date(`${holiday.date}T00:00:00`).toLocaleDateString('en-GB', { month: 'short' })}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.holidayName}>{holiday.description || 'Holiday'}</Text>
                  <Text style={styles.holidayWeekday}>
                    {new Date(`${holiday.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <LeaveApplicationForm
        visible={isFormVisible}
        currentUser={currentUser}
        allocatedLeaveTypes={balances.map(b => b.leaveType)}
        onClose={() => setIsFormVisible(false)}
        onCreated={handleCreated}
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
    paddingBottom: 40,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 10,
  },
  linkText: {
    color: '#10b981',
    fontWeight: '700',
    fontSize: 13,
    marginBottom: 10,
  },
  emptyText: {
    color: '#64748b',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 18,
  },
  balanceRow: {
    gap: 10,
    paddingBottom: 4,
  },
  balanceCard: {
    width: 150,
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 12,
    padding: 14,
  },
  balanceType: {
    fontSize: 12.5,
    color: '#94a3b8',
    fontWeight: '600',
  },
  balanceValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#ffffff',
    marginTop: 6,
  },
  balanceAllocated: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748b',
  },
  balanceTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#1e293b',
    marginTop: 10,
    overflow: 'hidden',
  },
  balanceFill: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#10b981',
  },
  balanceCaption: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 6,
  },
  requestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10b981',
    paddingVertical: 13,
    borderRadius: 10,
    marginTop: 14,
    marginBottom: 20,
  },
  requestBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  card: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
    flexShrink: 1,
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
  cardDescription: {
    fontSize: 13,
    color: '#94a3b8',
    marginBottom: 8,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 8,
    marginTop: 2,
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
  daysText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#10b981',
  },
  holidayList: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 12,
  },
  holidayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  holidayDateBadge: {
    width: 44,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  holidayDay: {
    color: '#10b981',
    fontSize: 16,
    fontWeight: '800',
  },
  holidayMonth: {
    color: '#10b981',
    fontSize: 10.5,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  holidayName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  holidayWeekday: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 2,
  },
});
