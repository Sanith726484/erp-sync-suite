import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ErpClientManager, LinkOption } from '../../api';
import { formatDisplayDate, shiftISO } from '../utils/dates';

// Shared form controls for the HRMS-style forms (expense claims, leave applications).

export const FieldLabel: React.FC<{ label: string; required?: boolean }> = ({ label, required }) => (
  <Text style={fieldStyles.inputLabel}>{label}{required ? ' *' : ''}</Text>
);

interface DateStepperProps {
  label?: string;
  required?: boolean;
  value: string;
  onChange: (iso: string) => void;
  minDate?: string;
  maxDate?: string;
}

export const DateStepper: React.FC<DateStepperProps> = ({ label, required, value, onChange, minDate, maxDate }) => {
  const step = (days: number) => {
    const next = shiftISO(value, days);
    if ((minDate && next < minDate) || (maxDate && next > maxDate)) return;
    onChange(next);
  };

  return (
    <>
      {label ? <FieldLabel label={label} required={required} /> : null}
      <View style={fieldStyles.dateNavRow}>
        <TouchableOpacity onPress={() => step(-1)} style={fieldStyles.dateNavBtn} disabled={!!minDate && value <= minDate}>
          <Ionicons name="chevron-back" size={16} color={minDate && value <= minDate ? '#334155' : '#94a3b8'} />
        </TouchableOpacity>
        <View style={fieldStyles.datePillDisplay}>
          <Ionicons name="calendar-outline" size={14} color="#10b981" style={{ marginRight: 6 }} />
          <Text style={fieldStyles.valueText}>{formatDisplayDate(value)}</Text>
        </View>
        <TouchableOpacity onPress={() => step(1)} style={fieldStyles.dateNavBtn} disabled={!!maxDate && value >= maxDate}>
          <Ionicons name="chevron-forward" size={16} color={maxDate && value >= maxDate ? '#334155' : '#94a3b8'} />
        </TouchableOpacity>
      </View>
    </>
  );
};

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface SelectFieldProps {
  label: string;
  required?: boolean;
  value: string;
  options: SelectOption[];
  placeholder: string;
  emptyText: string;
  onChange: (value: string) => void;
}

export const SelectField: React.FC<SelectFieldProps> = ({ label, required, value, options, placeholder, emptyText, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const selected = options.find(o => o.value === value);

  return (
    <>
      <FieldLabel label={label} required={required} />
      <TouchableOpacity style={fieldStyles.selectInput} onPress={() => setIsOpen(prev => !prev)}>
        <Text style={value ? fieldStyles.valueText : fieldStyles.placeholderText} numberOfLines={1}>
          {selected?.label || value || placeholder}
        </Text>
        <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={16} color="#94a3b8" />
      </TouchableOpacity>
      {isOpen && (
        <View style={fieldStyles.pickerList}>
          {options.length === 0 ? (
            <Text style={fieldStyles.pickerEmpty}>{emptyText}</Text>
          ) : (
            options.map(option => {
              const isActive = option.value === value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[fieldStyles.pickerItem, isActive && fieldStyles.pickerItemActive]}
                  onPress={() => { onChange(option.value); setIsOpen(false); }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[fieldStyles.pickerItemText, isActive && { color: '#10b981' }]}>{option.label}</Text>
                    {option.sublabel ? <Text style={fieldStyles.pickerItemSub}>{option.sublabel}</Text> : null}
                  </View>
                  {isActive && <Ionicons name="checkmark" size={16} color="#10b981" />}
                </TouchableOpacity>
              );
            })
          )}
        </View>
      )}
    </>
  );
};

interface LinkFieldProps {
  label: string;
  required?: boolean;
  doctype: string;
  value: string;
  // Shown instead of the raw value (e.g. customer_name for a Customer ID).
  displayValue?: string;
  placeholder: string;
  filters?: Record<string, unknown>;
  onChange: (value: string, option?: LinkOption) => void;
}

// ERPNext Link field: type to search the doctype on the server, pick one value.
export const LinkField: React.FC<LinkFieldProps> = ({ label, required, doctype, value, displayValue, placeholder, filters, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<LinkOption[]>([]);
  const [searching, setSearching] = useState(false);
  const requestId = useRef(0);
  const filtersKey = JSON.stringify(filters || {});

  useEffect(() => {
    if (!isOpen) return;
    const id = ++requestId.current;
    setSearching(true);
    const timer = setTimeout(async () => {
      const client = ErpClientManager.getClient();
      const rows = client.searchLink ? await client.searchLink(doctype, query.trim(), filters) : [];
      if (id !== requestId.current) return;
      setResults(rows);
      setSearching(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [isOpen, query, doctype, filtersKey]);

  const close = () => {
    setIsOpen(false);
    setQuery('');
  };

  return (
    <>
      <FieldLabel label={label} required={required} />
      {isOpen ? (
        <View style={[fieldStyles.selectInput, fieldStyles.selectInputActive]}>
          <Ionicons name="search-outline" size={16} color="#64748b" style={{ marginRight: 8 }} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder={`Search ${doctype}...`}
            placeholderTextColor="#475569"
            style={fieldStyles.linkSearchInput}
            autoCorrect={false}
            autoCapitalize="none"
          />
          <TouchableOpacity onPress={close} hitSlop={8}>
            <Ionicons name="close" size={18} color="#94a3b8" />
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={fieldStyles.selectInput} onPress={() => setIsOpen(true)}>
          <Text style={value ? fieldStyles.valueText : fieldStyles.placeholderText} numberOfLines={1}>
            {displayValue || value || placeholder}
          </Text>
          <Ionicons name="search-outline" size={16} color="#94a3b8" />
        </TouchableOpacity>
      )}
      {isOpen && (
        <View style={fieldStyles.pickerList}>
          {searching && results.length === 0 ? (
            <ActivityIndicator color="#10b981" style={{ padding: 12 }} />
          ) : results.length === 0 ? (
            <Text style={fieldStyles.pickerEmpty}>No {doctype} found{query ? ` for '${query}'` : ''}.</Text>
          ) : (
            results.map(option => {
              const isActive = option.value === value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[fieldStyles.pickerItem, isActive && fieldStyles.pickerItemActive]}
                  onPress={() => { onChange(option.value, option); close(); }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[fieldStyles.pickerItemText, isActive && { color: '#10b981' }]}>{option.label || option.value}</Text>
                    {option.label ? <Text style={fieldStyles.pickerItemSub} numberOfLines={1}>{option.value}</Text> : null}
                    {option.description ? <Text style={fieldStyles.pickerItemSub} numberOfLines={1}>{option.description}</Text> : null}
                  </View>
                  {isActive && <Ionicons name="checkmark" size={16} color="#10b981" />}
                </TouchableOpacity>
              );
            })
          )}
        </View>
      )}
    </>
  );
};

export const ReadOnlyField: React.FC<{ label: string; value?: string }> = ({ label, value }) => (
  <>
    <FieldLabel label={label} />
    <View style={[fieldStyles.textInput, fieldStyles.readOnlyInput]}>
      <Text style={value ? fieldStyles.readOnlyText : fieldStyles.placeholderText}>{value || 'Not set'}</Text>
    </View>
  </>
);

export const fieldStyles = StyleSheet.create({
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94a3b8',
    marginBottom: 6,
    marginTop: 14,
  },
  selectInput: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  selectInputActive: {
    borderColor: '#10b981',
    paddingVertical: 8,
  },
  linkSearchInput: {
    flex: 1,
    color: '#ffffff',
    fontSize: 14,
    paddingVertical: 4,
  },
  valueText: {
    color: '#ffffff',
    fontSize: 14,
    flexShrink: 1,
  },
  placeholderText: {
    color: '#475569',
    fontSize: 14,
  },
  pickerList: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    marginTop: 6,
    overflow: 'hidden',
  },
  pickerEmpty: {
    color: '#64748b',
    fontSize: 12.5,
    padding: 12,
  },
  pickerItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  pickerItemActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
  },
  pickerItemText: {
    color: '#e2e8f0',
    fontSize: 14,
  },
  pickerItemSub: {
    color: '#64748b',
    fontSize: 11.5,
    marginTop: 2,
  },
  dateNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateNavBtn: {
    padding: 11,
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
  },
  datePillDisplay: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    paddingVertical: 11,
  },
  textInput: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: '#ffffff',
    fontSize: 14,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  readOnlyInput: {
    backgroundColor: '#0b111c',
  },
  readOnlyText: {
    color: '#cbd5e1',
    fontSize: 14,
  },
});
