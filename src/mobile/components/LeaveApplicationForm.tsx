import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, Modal, Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ErpClientManager, LeaveApplication, LeaveApplicationDefaults } from '../../api';
import { DateStepper, SelectField, ReadOnlyField, FieldLabel, fieldStyles } from './FormFields';
import { todayISO } from '../utils/dates';

interface LeaveApplicationFormProps {
  visible: boolean;
  currentUser: string;
  // Leave types with an allocation; others (e.g. Leave Without Pay) have no balance to exceed
  allocatedLeaveTypes: string[];
  onClose: () => void;
  onCreated: (application: LeaveApplication) => void;
}

const formatDays = (days: number): string => `${days} ${days === 1 ? 'day' : 'days'}`;

export const LeaveApplicationForm: React.FC<LeaveApplicationFormProps> = ({ visible, currentUser, allocatedLeaveTypes, onClose, onCreated }) => {
  const [defaults, setDefaults] = useState<LeaveApplicationDefaults | null>(null);
  const [defaultsError, setDefaultsError] = useState<string | null>(null);
  const [loadingDefaults, setLoadingDefaults] = useState(false);

  const [leaveType, setLeaveType] = useState('');
  const [fromDate, setFromDate] = useState(todayISO);
  const [toDate, setToDate] = useState(todayISO);
  const [halfDay, setHalfDay] = useState(false);
  const [halfDayDate, setHalfDayDate] = useState(todayISO);
  const [description, setDescription] = useState('');
  const [leaveApprover, setLeaveApprover] = useState('');
  const [saving, setSaving] = useState(false);

  const [totalLeaveDays, setTotalLeaveDays] = useState<number | null>(null);
  const [leaveBalance, setLeaveBalance] = useState<number | null>(null);
  const [calculating, setCalculating] = useState(false);

  const loadDefaults = async () => {
    setLoadingDefaults(true);
    setDefaultsError(null);
    try {
      const client = ErpClientManager.getClient();
      const data = await client.getLeaveApplicationDefaults(currentUser, todayISO());
      setDefaults(data);
      setLeaveApprover(data.leaveApprover || '');
    } catch (err: any) {
      setDefaultsError(err.message || 'Unable to load leave application details.');
    } finally {
      setLoadingDefaults(false);
    }
  };

  useEffect(() => {
    if (visible) {
      void loadDefaults();
    } else {
      // Start every new application from a clean form
      setLeaveType('');
      setFromDate(todayISO());
      setToDate(todayISO());
      setHalfDay(false);
      setDescription('');
      setTotalLeaveDays(null);
      setLeaveBalance(null);
    }
  }, [visible, currentUser]);

  // To Date can never be before From Date; the half-day date must fall inside the range
  useEffect(() => {
    if (toDate < fromDate) setToDate(fromDate);
  }, [fromDate]);

  useEffect(() => {
    if (halfDayDate < fromDate || halfDayDate > toDate) setHalfDayDate(fromDate);
  }, [fromDate, toDate]);

  // Leave days and balance come from HRMS, which accounts for holidays and the leave type's rules
  useEffect(() => {
    if (!visible || !leaveType) return;
    let cancelled = false;
    setCalculating(true);
    ErpClientManager.getClient()
      .getLeaveDays(currentUser, { leaveType, fromDate, toDate, halfDay, halfDayDate })
      .then(result => {
        if (cancelled) return;
        setTotalLeaveDays(result.totalLeaveDays);
        setLeaveBalance(result.leaveBalance);
      })
      .catch(err => console.warn('Failed to calculate leave days:', err))
      .finally(() => { if (!cancelled) setCalculating(false); });
    return () => { cancelled = true; };
  }, [visible, leaveType, fromDate, toDate, halfDay, halfDayDate]);

  const isMultiDay = fromDate !== toDate;
  const exceedsBalance = totalLeaveDays !== null && leaveBalance !== null
    && allocatedLeaveTypes.includes(leaveType) && totalLeaveDays > leaveBalance;

  const handleSave = async () => {
    if (!leaveType) {
      Alert.alert('Missing Details', 'Please select a leave type.');
      return;
    }
    if (defaults?.approverMandatory && !leaveApprover) {
      Alert.alert('Missing Details', 'Please select a leave approver.');
      return;
    }

    setSaving(true);
    try {
      const client = ErpClientManager.getClient();
      const created = await client.createLeaveApplication({
        leaveType,
        fromDate,
        toDate,
        halfDay,
        halfDayDate: halfDay ? (isMultiDay ? halfDayDate : fromDate) : undefined,
        description: description.trim() || undefined,
        leaveApprover: leaveApprover || undefined,
        postingDate: todayISO(),
      }, currentUser);
      onCreated(created);
    } catch (err: any) {
      Alert.alert('Leave Request Failed', err.message || 'Unable to create the leave application.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>New Leave Application</Text>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={22} color="#94a3b8" />
          </TouchableOpacity>
        </View>

        {loadingDefaults ? (
          <ActivityIndicator color="#10b981" style={{ marginTop: 40 }} />
        ) : defaultsError ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={28} color="#ef4444" />
            <Text style={styles.errorText}>{defaultsError}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={loadDefaults}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
              <SelectField
                label="Leave Type"
                required
                value={leaveType}
                options={(defaults?.leaveTypes || []).map(type => ({ value: type, label: type }))}
                placeholder="Select leave type"
                emptyText="No leave types allocated to you. Contact HR."
                onChange={setLeaveType}
              />

              <DateStepper label="From Date" required value={fromDate} onChange={setFromDate} />
              <DateStepper label="To Date" required value={toDate} onChange={setToDate} minDate={fromDate} />

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Half Day</Text>
                <Switch
                  value={halfDay}
                  onValueChange={setHalfDay}
                  trackColor={{ false: '#334155', true: 'rgba(16, 185, 129, 0.5)' }}
                  thumbColor={halfDay ? '#10b981' : '#94a3b8'}
                />
              </View>
              {halfDay && isMultiDay && (
                <DateStepper
                  label="Half Day Date"
                  required
                  value={halfDayDate}
                  onChange={setHalfDayDate}
                  minDate={fromDate}
                  maxDate={toDate}
                />
              )}

              <ReadOnlyField
                label="Total Leave Days"
                value={!leaveType ? undefined : calculating ? 'Calculating...' : totalLeaveDays !== null ? formatDays(totalLeaveDays) : undefined}
              />
              <ReadOnlyField
                label="Leave Balance Before Application"
                value={!leaveType ? undefined : calculating ? 'Calculating...' : leaveBalance !== null ? formatDays(leaveBalance) : undefined}
              />
              {exceedsBalance && !calculating && (
                <Text style={styles.warningText}>
                  This request is more than your available balance. HRMS may reject it unless negative balance is allowed for this leave type.
                </Text>
              )}

              <FieldLabel label="Reason" />
              <TextInput
                style={[fieldStyles.textInput, fieldStyles.textArea]}
                value={description}
                onChangeText={setDescription}
                placeholder="Reason for leave"
                placeholderTextColor="#475569"
                multiline
              />

              <SelectField
                label="Leave Approver"
                required={defaults?.approverMandatory}
                value={leaveApprover}
                options={(defaults?.approvers || []).map(a => ({ value: a.id, label: a.fullName || a.id, sublabel: a.fullName ? a.id : undefined }))}
                placeholder="Select leave approver"
                emptyText="No leave approvers set for your department."
                onChange={setLeaveApprover}
              />
            </ScrollView>

            <View style={styles.footer}>
              <TouchableOpacity
                style={[styles.saveBtn, (saving || !leaveType) && styles.saveBtnDisabled]}
                onPress={handleSave}
                disabled={saving || !leaveType}
              >
                {saving ? <ActivityIndicator color="#ffffff" size="small" /> : <Text style={styles.saveBtnText}>Save</Text>}
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: '#05080e',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    backgroundColor: '#090d16',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#ffffff',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: '#1e293b',
  },
  modalBody: {
    padding: 20,
    paddingBottom: 40,
  },
  errorBox: {
    alignItems: 'center',
    padding: 32,
    gap: 12,
  },
  errorText: {
    color: '#94a3b8',
    fontSize: 13.5,
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryBtnText: {
    color: '#ffffff',
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  switchLabel: {
    color: '#ffffff',
    fontSize: 14,
  },
  warningText: {
    color: '#f59e0b',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
  },
  footer: {
    padding: 16,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    backgroundColor: '#090d16',
  },
  saveBtn: {
    backgroundColor: '#10b981',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: '#374151',
  },
  saveBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 15,
  },
});
