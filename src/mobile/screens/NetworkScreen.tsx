import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ErpClientManager, Customer, NetworkPartyKind } from '../../api';
import { FieldLabel, SelectField, SelectOption, ReadOnlyField, fieldStyles } from '../components/FormFields';
import { Alert } from 'react-native';

type Section = 'dealers' | 'Sub Dealer' | 'Farmer';

const emptyForm = { name: '', mobile: '', email: '', village: '', district: '', state: '', parentDealer: '', landAcres: '', crops: '' };

export const NetworkScreen: React.FC = () => {
  const [section, setSection] = useState<Section>('dealers');
  const [dealers, setDealers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDealer, setSelectedDealer] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    ErpClientManager.getClient().getCustomers()
      .then(setDealers)
      .catch(() => setDealers([]))
      .finally(() => setLoading(false));
  }, []);

  const dealerOptions: SelectOption[] = dealers.map(d => ({ value: d.id, label: d.name, sublabel: d.mobile ? `${d.id} · ${d.mobile}` : d.id }));
  const dealer = dealers.find(d => d.id === selectedDealer);
  const set = (key: keyof typeof emptyForm) => (v: string) => setForm(f => ({ ...f, [key]: v }));

  const switchSection = (s: Section) => {
    setSection(s);
    setForm(emptyForm);
  };

  const handleSave = async (kind: NetworkPartyKind) => {
    if (!form.name.trim()) return Alert.alert('Validation Error', 'Name is required.');
    if (!/^[0-9+\-\s]{7,15}$/.test(form.mobile.trim())) return Alert.alert('Validation Error', 'Enter a valid mobile number.');
    if (kind === 'Sub Dealer' && !form.parentDealer) return Alert.alert('Validation Error', 'Select the dealer this sub-dealer belongs to.');
    const acres = form.landAcres.trim() ? Number(form.landAcres) : undefined;
    if (acres !== undefined && (isNaN(acres) || acres < 0)) return Alert.alert('Validation Error', 'Land area must be a positive number.');

    const client = ErpClientManager.getClient();
    if (!client.createNetworkParty) return Alert.alert('Not supported', 'This server connection cannot register new parties.');
    setSaving(true);
    try {
      const created = await client.createNetworkParty({
        kind,
        name: form.name,
        mobile: form.mobile,
        email: form.email,
        village: form.village.trim(),
        district: form.district.trim(),
        state: form.state.trim(),
        parentDealer: form.parentDealer || undefined,
        landAcres: acres,
        crops: form.crops.trim(),
      });
      Alert.alert(`${kind} registered`, `${created.name} (${created.id}) has been saved.`);
      setForm(emptyForm);
    } catch (err: any) {
      Alert.alert('Could not save', err?.message || 'Unknown error');
    } finally {
      setSaving(false);
    }
  };

  const textField = (label: string, key: keyof typeof emptyForm, opts: { required?: boolean; keyboard?: any; placeholder?: string; multiline?: boolean } = {}) => (
    <>
      <FieldLabel label={label} required={opts.required} />
      <TextInput
        style={[fieldStyles.textInput, opts.multiline && fieldStyles.textArea]}
        value={form[key]}
        onChangeText={set(key)}
        placeholder={opts.placeholder || label}
        placeholderTextColor="#475569"
        keyboardType={opts.keyboard}
        multiline={opts.multiline}
        autoCapitalize={opts.keyboard === 'email-address' ? 'none' : 'words'}
      />
    </>
  );

  const tabs: { id: Section; label: string }[] = [
    { id: 'dealers', label: 'Dealers' },
    { id: 'Sub Dealer', label: 'Sub-Dealer' },
    { id: 'Farmer', label: 'Farmer' },
  ];

  return (
    <KeyboardAvoidingView style={styles.wrapper} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.segment}>
        {tabs.map(t => (
          <TouchableOpacity key={t.id} style={[styles.segmentBtn, section === t.id && styles.segmentBtnActive]} onPress={() => switchSection(t.id)}>
            <Text style={[styles.segmentText, section === t.id && styles.segmentTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {section === 'dealers' ? (
          loading ? <ActivityIndicator color="#10b981" style={{ marginTop: 30 }} /> : (
            <>
              <Text style={styles.title}>Dealers</Text>
              <SelectField
                label="Select Dealer"
                value={selectedDealer}
                options={dealerOptions}
                placeholder="Choose a dealer..."
                emptyText="No dealers found."
                onChange={setSelectedDealer}
              />
              {dealer && (
                <View style={styles.card}>
                  <ReadOnlyField label="Dealer ID" value={dealer.id} />
                  <ReadOnlyField label="Name" value={dealer.name} />
                  <ReadOnlyField label="Mobile" value={dealer.mobile} />
                  <ReadOnlyField label="Email" value={dealer.email} />
                </View>
              )}
            </>
          )
        ) : (
          <>
            <Text style={styles.title}>{section === 'Sub Dealer' ? 'Register Sub-Dealer' : 'Register Farmer'}</Text>
            {textField(section === 'Sub Dealer' ? 'Sub-Dealer / Firm Name' : 'Farmer Name', 'name', { required: true })}
            {textField('Mobile Number', 'mobile', { required: true, keyboard: 'phone-pad' })}
            {textField('Email', 'email', { keyboard: 'email-address' })}
            <SelectField
              label={section === 'Sub Dealer' ? 'Parent Dealer' : 'Dealer (optional)'}
              required={section === 'Sub Dealer'}
              value={form.parentDealer}
              options={dealerOptions}
              placeholder="Choose a dealer..."
              emptyText="No dealers found."
              onChange={set('parentDealer')}
            />
            {textField('Village / Town', 'village')}
            {textField('District', 'district')}
            {textField('State', 'state')}
            {section === 'Farmer' && (
              <>
                {textField('Land Area (acres)', 'landAcres', { keyboard: 'decimal-pad' })}
                {textField('Crops Grown', 'crops', { placeholder: 'e.g. Cotton, Paddy' })}
              </>
            )}
            <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.6 }]} disabled={saving} onPress={() => handleSave(section as NetworkPartyKind)}>
              {saving ? <ActivityIndicator color="#fff" /> : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={18} color="#fff" style={{ marginRight: 6 }} />
                  <Text style={styles.saveText}>Save {section}</Text>
                </>
              )}
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: '#05080e' },
  segment: { flexDirection: 'row', margin: 16, marginBottom: 0, backgroundColor: '#090d16', borderRadius: 10, borderWidth: 1, borderColor: '#1e293b', padding: 3 },
  segmentBtn: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 8 },
  segmentBtnActive: { backgroundColor: 'rgba(16, 185, 129, 0.15)' },
  segmentText: { color: '#64748b', fontWeight: '700', fontSize: 13 },
  segmentTextActive: { color: '#10b981' },
  container: { padding: 16, paddingBottom: 60 },
  title: { fontSize: 22, fontWeight: '800', color: '#ffffff' },
  card: { marginTop: 8 },
  saveBtn: { flexDirection: 'row', backgroundColor: '#10b981', borderRadius: 10, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  saveText: { color: '#ffffff', fontWeight: '800', fontSize: 15 },
});
