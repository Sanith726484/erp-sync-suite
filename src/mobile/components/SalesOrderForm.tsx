import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ErpClientManager,
  Order,
  OrderItem,
  SalesOrderType,
  SalesOrderDefaults,
  CustomerCreditStatus,
} from '../../api';
import { DateStepper, SelectField, ReadOnlyField, LinkField, FieldLabel, fieldStyles } from './FormFields';
import { CreditLimitBanner, isCreditSubmitBlocked } from './CreditLimitBanner';
import { todayISO, shiftISO, formatDisplayDate } from '../utils/dates';

// Mobile version of the ERPNext Sales Order desk form: same fields, same order, same defaults.
//   Details tab: Customer, Date, Order Type, Delivery Date, Customer's Purchase Order,
//                Currency and Price List, (credit banner), Items, Totals
//   Terms tab:   Terms and Conditions Details
// Prices come from ERPNext's get_item_details against the chosen Price List, so Item Prices
// and Pricing Rules apply exactly as they do in the desk form.

// Draft first, then Submit, as on the desk form: a new order only offers Save, which creates a Draft.
// Once saved (and with no unsaved edits) the button turns into Submit. Editing the Draft brings Save back.

interface SalesOrderFormProps {
  visible: boolean;
  // When checked in at a dealer, orders can only be created for that dealer.
  lockedCustomer?: string;
  onClose: () => void;
  // Draft created or updated: the form stays open so it can be submitted.
  onSaved: (order: Order) => void;
  // Draft submitted: the form closes.
  onSubmitted: (order: Order) => void;
}

const ORDER_TYPES: SalesOrderType[] = ['Sales', 'Maintenance', 'Shopping Cart'];
const ITEM_FILTERS = { is_sales_item: 1, disabled: 0, has_variants: 0 };
const PRICE_LIST_FILTERS = { selling: 1, enabled: 1 };

interface ItemDraft {
  itemCode: string;
  itemName: string;
  description?: string;
  uom: string;
  conversionFactor: number;
  priceListRate: number;
  deliveryDate: string;
  qty: string;
  discount: string;
  rate: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const toNum = (s: string) => {
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
};

export const SalesOrderForm: React.FC<SalesOrderFormProps> = ({ visible, lockedCustomer, onClose, onSaved, onSubmitted }) => {
  const [tab, setTab] = useState<'details' | 'terms'>('details');

  // Header
  const [customer, setCustomer] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [transactionDate, setTransactionDate] = useState(() => todayISO());
  const [orderType, setOrderType] = useState<SalesOrderType>('Sales');
  const [deliveryDate, setDeliveryDate] = useState(() => shiftISO(todayISO(), 7));
  const [poNo, setPoNo] = useState('');
  const [priceList, setPriceList] = useState('');
  const [terms, setTerms] = useState('');

  // Party defaults (company, currency, price list) from ERPNext
  const [defaults, setDefaults] = useState<SalesOrderDefaults | null>(null);
  const [loadingParty, setLoadingParty] = useState(false);
  const [repricing, setRepricing] = useState(false);

  const [items, setItems] = useState<OrderItem[]>([]);
  const [saving, setSaving] = useState<'save' | 'submit' | null>(null);

  // The Draft as last saved in ERPNext, and a snapshot of the form at that moment.
  const [savedOrder, setSavedOrder] = useState<Order | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);

  // Item row sheet
  const [isItemSheetOpen, setIsItemSheetOpen] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draft, setDraft] = useState<ItemDraft | null>(null);
  const [loadingItem, setLoadingItem] = useState(false);

  // Credit / Overdue limit
  const [creditStatus, setCreditStatus] = useState<CustomerCreditStatus | null>(null);
  const creditRequestId = useRef(0);

  const currency = defaults?.currency || 'INR';
  const money = (value: number) => {
    const amount = value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return currency === 'INR' ? `₹ ${amount}` : `${currency} ${amount}`;
  };

  // Totals, as in the Sales Order "Totals" section
  const totalQty = items.reduce((sum, i) => sum + i.qty, 0);
  const total = round2(items.reduce((sum, i) => sum + i.amount, 0));
  const snapshotOf = (rows: OrderItem[]) =>
    JSON.stringify({ customer, transactionDate, orderType, deliveryDate, poNo, priceList, terms, rows });
  const isDirty = !savedOrder || snapshotOf(items) !== savedSnapshot;

  // Once saved, show ERPNext's own totals (they include taxes); while editing, the local estimate.
  const useServerTotals = !isDirty && !!savedOrder;
  const grandTotal = useServerTotals ? savedOrder!.grandTotal : total;
  const taxes = round2(grandTotal - total);
  const roundedTotal = useServerTotals && savedOrder!.roundedTotal ? savedOrder!.roundedTotal : Math.round(grandTotal);
  const roundingAdjustment = round2(roundedTotal - grandTotal);

  const submitBlocked = isCreditSubmitBlocked(creditStatus);

  // Start every new order from a clean form
  useEffect(() => {
    if (visible) return;
    setTab('details');
    setCustomer('');
    setCustomerName('');
    setTransactionDate(todayISO());
    setOrderType('Sales');
    setDeliveryDate(shiftISO(todayISO(), 7));
    setPoNo('');
    setPriceList('');
    setTerms('');
    setDefaults(null);
    setItems([]);
    setCreditStatus(null);
    setSavedOrder(null);
    setSavedSnapshot(null);
  }, [visible]);

  // Checked in at a dealer: preselect that dealer
  useEffect(() => {
    if (visible && lockedCustomer && customer !== lockedCustomer) {
      void handleCustomerChange(lockedCustomer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, lockedCustomer]);

  // Re-check the customer's credit position when the customer or total changes (debounced like the desk form).
  useEffect(() => {
    const requestId = ++creditRequestId.current;
    if (!visible || !customer) {
      setCreditStatus(null);
      return;
    }
    const timer = setTimeout(async () => {
      const client = ErpClientManager.getClient();
      const status = client.getCustomerCreditStatus
        ? await client.getCustomerCreditStatus(customer, total, defaults?.company)
        : null;
      if (requestId === creditRequestId.current) setCreditStatus(status);
    }, 400);
    return () => clearTimeout(timer);
  }, [visible, customer, total, defaults?.company]);

  // Re-apply the price list to every row, like changing "Price List" on the desk form.
  const repriceItems = async (newPriceList: string, party: SalesOrderDefaults, rows: OrderItem[]) => {
    const client = ErpClientManager.getClient();
    if (!client.getSalesOrderItemDetails || rows.length === 0) return;
    setRepricing(true);
    try {
      const updated = await Promise.all(rows.map(async row => {
        const d = await client.getSalesOrderItemDetails!({
          itemCode: row.itemCode,
          customer,
          company: party.company,
          sellingPriceList: newPriceList,
          currency: party.currency,
          qty: row.qty,
          transactionDate,
          orderType,
        });
        const rate = round2(d.rate);
        return { ...row, priceListRate: d.priceListRate, discountPercentage: d.discountPercentage, rate, amount: round2(row.qty * rate) };
      }));
      setItems(updated);
    } catch (err: any) {
      Alert.alert('Price List', err.message || 'Unable to apply the price list to the items.');
    } finally {
      setRepricing(false);
    }
  };

  const handleCustomerChange = async (id: string, label?: string) => {
    setCustomer(id);
    setCustomerName(label || id);
    const client = ErpClientManager.getClient();
    if (!client.getSalesOrderDefaults) return;
    setLoadingParty(true);
    try {
      const party = await client.getSalesOrderDefaults(id, transactionDate);
      setDefaults(party);
      if (party.customerName) setCustomerName(party.customerName);
      // Customer / Customer Group price list wins, as in ERPNext; otherwise keep the one already chosen.
      const nextPriceList = party.sellingPriceList || priceList;
      if (nextPriceList !== priceList) {
        setPriceList(nextPriceList);
        await repriceItems(nextPriceList, party, items);
      }
    } catch (err: any) {
      Alert.alert('Customer', err.message || 'Unable to load customer details.');
    } finally {
      setLoadingParty(false);
    }
  };

  const handlePriceListChange = async (value: string) => {
    setPriceList(value);
    if (defaults) await repriceItems(value, defaults, items);
  };

  // Header Delivery Date is copied to every row, as on the desk form.
  const handleDeliveryDateChange = (iso: string) => {
    setDeliveryDate(iso);
    setItems(prev => prev.map(i => ({ ...i, deliveryDate: iso })));
  };

  const handleTransactionDateChange = (iso: string) => {
    setTransactionDate(iso);
    if (deliveryDate < iso) handleDeliveryDateChange(iso);
  };

  // ---- Item rows ----

  const openItemSheet = (idx: number | null) => {
    if (!customer || !defaults) {
      Alert.alert('Missing Details', 'Please select a Customer first.');
      return;
    }
    if (!priceList) {
      Alert.alert('Missing Details', 'Please select a Price List first.');
      return;
    }
    if (idx === null) {
      setDraft(null);
    } else {
      const row = items[idx];
      setDraft({
        itemCode: row.itemCode,
        itemName: row.itemName,
        uom: row.uom || 'Nos',
        conversionFactor: row.conversionFactor || 1,
        priceListRate: row.priceListRate || 0,
        deliveryDate: row.deliveryDate || deliveryDate,
        qty: String(row.qty),
        discount: String(row.discountPercentage || 0),
        rate: String(row.rate),
      });
    }
    setEditingIdx(idx);
    setIsItemSheetOpen(true);
  };

  const handleItemPicked = async (itemCode: string) => {
    if (!defaults) return;
    const client = ErpClientManager.getClient();
    if (!client.getSalesOrderItemDetails) return;
    const qty = draft ? toNum(draft.qty) || 1 : 1;
    setLoadingItem(true);
    try {
      const d = await client.getSalesOrderItemDetails({
        itemCode,
        customer,
        company: defaults.company,
        sellingPriceList: priceList,
        currency: defaults.currency,
        qty,
        transactionDate,
        orderType,
      });
      setDraft({
        itemCode: d.itemCode,
        itemName: d.itemName,
        description: d.description,
        uom: d.uom,
        conversionFactor: d.conversionFactor,
        priceListRate: d.priceListRate,
        deliveryDate: draft?.deliveryDate || deliveryDate,
        qty: String(qty),
        discount: String(round2(d.discountPercentage)),
        rate: String(round2(d.rate)),
      });
    } catch (err: any) {
      Alert.alert('Item', err.message || 'Unable to load item details.');
    } finally {
      setLoadingItem(false);
    }
  };

  // Discount (%) drives Rate, and editing Rate below the Price List Rate back-fills the discount.
  const setDraftDiscount = (text: string) => {
    setDraft(prev => prev && ({
      ...prev,
      discount: text,
      rate: prev.priceListRate ? String(round2(prev.priceListRate * (1 - toNum(text) / 100))) : prev.rate,
    }));
  };

  const setDraftRate = (text: string) => {
    setDraft(prev => {
      if (!prev) return prev;
      const r = toNum(text);
      const discount = prev.priceListRate && r < prev.priceListRate
        ? String(round2((1 - r / prev.priceListRate) * 100))
        : '0';
      return { ...prev, rate: text, discount };
    });
  };

  const draftQty = draft ? toNum(draft.qty) : 0;
  const draftRate = draft ? toNum(draft.rate) : 0;
  const draftDiscount = draft ? toNum(draft.discount) : 0;
  const isDraftValid = !!draft && draftQty > 0 && draftRate >= 0 && draftDiscount >= 0 && draftDiscount <= 100;

  const saveItem = () => {
    if (!draft || !isDraftValid) return;
    const rate = round2(draftRate);
    const row: OrderItem = {
      itemCode: draft.itemCode,
      itemName: draft.itemName,
      qty: draftQty,
      uom: draft.uom,
      conversionFactor: draft.conversionFactor,
      priceListRate: draft.priceListRate,
      discountPercentage: draftDiscount,
      rate,
      amount: round2(draftQty * rate),
      deliveryDate: draft.deliveryDate,
    };
    setItems(prev => (editingIdx === null ? [...prev, row] : prev.map((r, i) => (i === editingIdx ? row : r))));
    setIsItemSheetOpen(false);
  };

  const deleteItem = () => {
    if (editingIdx === null) return;
    setItems(prev => prev.filter((_, i) => i !== editingIdx));
    setIsItemSheetOpen(false);
  };

  // ---- Save / Submit ----

  const validate = (): string | null => {
    if (!customer) return 'Customer is mandatory.';
    if (!orderType) return 'Order Type is mandatory.';
    if (!priceList) return 'Price List is mandatory.';
    if (items.length === 0) return 'Please add at least one item.';
    if (orderType === 'Sales') {
      if (deliveryDate < transactionDate) return 'Delivery Date cannot be before the Sales Order Date.';
      const early = items.find(i => (i.deliveryDate || deliveryDate) < transactionDate);
      if (early) return `Row: ${early.itemName}: Delivery Date cannot be before the Sales Order Date.`;
    }
    return null;
  };

  // Save: insert a new Draft, or update the existing one.
  const handleSave = async () => {
    const error = validate();
    if (error) return Alert.alert('Missing Details', error);
    const client = ErpClientManager.getClient();
    if (savedOrder && !client.updateOrder) {
      return Alert.alert('Save Failed', 'This server connection cannot update Sales Orders.');
    }
    const payload: Order = {
      customer,
      customerName,
      company: defaults?.company,
      orderType,
      transactionDate,
      deliveryDate,
      poNo: poNo.trim() || undefined,
      sellingPriceList: priceList,
      terms: terms.trim() || undefined,
      items,
      grandTotal: total,
      currency,
    };
    setSaving('save');
    try {
      const saved = savedOrder?.id
        ? await client.updateOrder!(savedOrder.id, payload)
        : await client.createOrder(payload);
      // Reload the rows as ERPNext stored them (pricing rules may have adjusted rates).
      const rows = saved.items.length > 0
        ? saved.items.map(r => ({ ...r, amount: round2(r.amount), rate: round2(r.rate) }))
        : items;
      setItems(rows);
      setSavedOrder(saved);
      setSavedSnapshot(snapshotOf(rows));
      onSaved(saved);
    } catch (err: any) {
      Alert.alert('Save Failed', err.message || 'Unable to save the order in ERPNext.');
    } finally {
      setSaving(null);
    }
  };

  // Submit: only offered for a saved Draft with no unsaved changes.
  const handleSubmit = () => {
    if (!savedOrder?.id || isDirty) return;
    const client = ErpClientManager.getClient();
    if (!client.submitOrder) {
      return Alert.alert('Submit Failed', 'This server connection cannot submit Sales Orders.');
    }
    if (submitBlocked) {
      // Same rule as ERPNext: the Draft stays saved, but cannot be submitted.
      Alert.alert(
        'Customer Limit Exceeded',
        `This customer has crossed its Credit / Overdue Limit, so ${savedOrder.id} cannot be submitted. It stays saved as a Draft.`,
      );
      return;
    }
    Alert.alert('Confirm', `Permanently Submit ${savedOrder.id}?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes',
        onPress: async () => {
          setSaving('submit');
          try {
            const submitted = await client.submitOrder!(savedOrder.id!);
            onSubmitted(submitted);
          } catch (err: any) {
            Alert.alert('Submit Failed', err.message || 'Unable to submit the order in ERPNext.');
          } finally {
            setSaving(null);
          }
        },
      },
    ]);
  };

  const busy = saving !== null || loadingParty || repricing;
  const docLabel = !savedOrder ? 'Not Saved' : isDirty ? 'Not Saved' : 'Draft';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <View>
            <Text style={styles.modalTitle}>{savedOrder?.id || 'New Sales Order'}</Text>
            <Text style={[styles.modalSubtitle, docLabel === 'Draft' && styles.modalSubtitleDraft]}>{docLabel}</Text>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={22} color="#94a3b8" />
          </TouchableOpacity>
        </View>

        <View style={styles.tabRow}>
          {(['details', 'terms'] as const).map(t => (
            <TouchableOpacity key={t} style={[styles.tabBtn, tab === t && styles.tabBtnActive]} onPress={() => setTab(t)}>
              <Text style={[styles.tabBtnText, tab === t && styles.tabBtnTextActive]}>
                {t === 'details' ? 'Details' : 'Terms'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
          {tab === 'details' ? (
            <>
              {lockedCustomer ? (
                <ReadOnlyField label="Customer (checked in)" value={customerName || lockedCustomer} />
              ) : (
                <LinkField
                  label="Customer"
                  required
                  doctype="Customer"
                  value={customer}
                  displayValue={customerName}
                  placeholder="Select customer"
                  onChange={(value, option) => void handleCustomerChange(value, option?.label)}
                />
              )}
              {loadingParty && <Text style={styles.hintText}>Fetching customer details…</Text>}

              <DateStepper label="Date" required value={transactionDate} onChange={handleTransactionDateChange} />

              <SelectField
                label="Order Type"
                required
                value={orderType}
                options={ORDER_TYPES.map(t => ({ value: t, label: t }))}
                placeholder="Select order type"
                emptyText=""
                onChange={v => setOrderType(v as SalesOrderType)}
              />

              <DateStepper
                label="Delivery Date"
                required={orderType === 'Sales'}
                value={deliveryDate}
                onChange={handleDeliveryDateChange}
                minDate={transactionDate}
              />

              <FieldLabel label="Customer's Purchase Order" />
              <TextInput
                style={fieldStyles.textInput}
                value={poNo}
                onChangeText={setPoNo}
                placeholder="Customer PO number"
                placeholderTextColor="#475569"
              />

              {/* Currency and Price List */}
              <Text style={styles.sectionHeading}>Currency and Price List</Text>
              <ReadOnlyField label="Currency" value={defaults ? currency : undefined} />
              <LinkField
                label="Price List"
                required
                doctype="Price List"
                value={priceList}
                placeholder="Select price list"
                filters={PRICE_LIST_FILTERS}
                onChange={value => void handlePriceListChange(value)}
              />
              {repricing && <Text style={styles.hintText}>Applying price list to items…</Text>}

              {/* Credit / Overdue Limit banner, between price list and items as on the desk form */}
              <View style={{ marginTop: 16 }}>
                <CreditLimitBanner customerName={customerName || customer} status={creditStatus} />
              </View>

              {/* Items child table */}
              <View style={styles.tableHeader}>
                <Text style={styles.sectionTitle}>Items <Text style={styles.requiredStar}>*</Text></Text>
                <TouchableOpacity style={styles.addBtn} onPress={() => openItemSheet(null)} disabled={busy}>
                  <Ionicons name="add" size={18} color="#10b981" />
                  <Text style={styles.addBtnText}>Add Row</Text>
                </TouchableOpacity>
              </View>

              {items.length === 0 ? (
                <TouchableOpacity style={styles.emptyTable} onPress={() => openItemSheet(null)} disabled={busy}>
                  <Text style={styles.emptyTableText}>No Data</Text>
                  <Text style={styles.emptyTableHint}>
                    {customer ? 'Tap Add Row to add an item' : 'Select a Customer to start adding items'}
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.table}>
                  {items.map((item, idx) => (
                    <TouchableOpacity
                      key={`${item.itemCode}-${idx}`}
                      style={[styles.tableRow, idx === items.length - 1 && { borderBottomWidth: 0 }]}
                      onPress={() => openItemSheet(idx)}
                      disabled={busy}
                    >
                      <Text style={styles.rowIdx}>{idx + 1}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.tableRowTitle} numberOfLines={2}>{item.itemName}</Text>
                        <Text style={styles.tableRowSub}>
                          {item.qty} {item.uom || ''} × {money(item.rate)}
                          {item.discountPercentage ? ` (−${item.discountPercentage}%)` : ''}
                        </Text>
                        <Text style={styles.tableRowSub}>Delivery: {formatDisplayDate(item.deliveryDate || deliveryDate, false)}</Text>
                      </View>
                      <Text style={styles.tableRowAmount}>{money(item.amount)}</Text>
                      <Ionicons name="chevron-forward" size={18} color="#64748b" />
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* Totals */}
              <Text style={styles.sectionHeading}>Totals</Text>
              <View style={styles.totalsCard}>
                <TotalRow label="Total Quantity" value={String(totalQty)} />
                <TotalRow label={`Total (${currency})`} value={money(total)} />
                {useServerTotals && taxes !== 0 && (
                  <TotalRow label={`Total Taxes and Charges (${currency})`} value={money(taxes)} />
                )}
                <TotalRow label={`Grand Total (${currency})`} value={money(grandTotal)} />
                <TotalRow label={`Rounding Adjustment (${currency})`} value={money(roundingAdjustment)} />
                <TotalRow label={`Rounded Total (${currency})`} value={money(roundedTotal)} strong />
              </View>
              {!useServerTotals && (
                <Text style={styles.hintText}>
                  Taxes from the customer's Sales Taxes and Charges Template, if any, are added by ERPNext when the order is saved.
                </Text>
              )}
            </>
          ) : (
            <>
              <FieldLabel label="Terms and Conditions Details" />
              <TextInput
                style={[fieldStyles.textInput, styles.termsInput]}
                value={terms}
                onChangeText={setTerms}
                placeholder="Terms, delivery instructions or remarks"
                placeholderTextColor="#475569"
                multiline
              />
            </>
          )}
        </ScrollView>

        {/* One primary action, as on the desk form: Save while there are unsaved changes, then Submit. */}
        <View style={styles.footer}>
          {isDirty ? (
            <TouchableOpacity style={[styles.primaryBtn, busy && styles.btnDisabled]} onPress={() => void handleSave()} disabled={busy}>
              {saving === 'save' ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.primaryBtnText}>{savedOrder ? 'Save Changes' : 'Save as Draft'}</Text>
              )}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.primaryBtn, submitBlocked && styles.primaryBtnBlocked, busy && styles.btnDisabled]}
              onPress={handleSubmit}
              disabled={busy}
            >
              {saving === 'submit' ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {submitBlocked && <Ionicons name="lock-closed" size={15} color="#ffffff" style={{ marginRight: 6 }} />}
                  <Text style={styles.primaryBtnText}>{submitBlocked ? 'Submit Blocked' : 'Submit'}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}
        </View>

        {/* Add / edit item row sheet */}
        <Modal visible={isItemSheetOpen} transparent animationType="slide" onRequestClose={() => setIsItemSheetOpen(false)}>
          <View style={styles.sheetOverlay}>
            <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setIsItemSheetOpen(false)} />
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>{editingIdx === null ? 'New Item' : `Editing Row #${editingIdx + 1}`}</Text>
              <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
                <LinkField
                  label="Item Code"
                  required
                  doctype="Item"
                  value={draft?.itemCode || ''}
                  displayValue={draft?.itemName}
                  placeholder="Select item"
                  filters={ITEM_FILTERS}
                  onChange={value => void handleItemPicked(value)}
                />

                {loadingItem ? (
                  <ActivityIndicator color="#10b981" style={{ marginTop: 20 }} />
                ) : draft ? (
                  <>
                    <DateStepper
                      label="Delivery Date"
                      required={orderType === 'Sales'}
                      value={draft.deliveryDate}
                      onChange={d => setDraft(prev => prev && ({ ...prev, deliveryDate: d }))}
                      minDate={transactionDate}
                    />

                    <View style={styles.twoCol}>
                      <View style={{ flex: 1 }}>
                        <FieldLabel label="Quantity" required />
                        <TextInput
                          style={fieldStyles.textInput}
                          value={draft.qty}
                          onChangeText={text => setDraft(prev => prev && ({ ...prev, qty: text }))}
                          keyboardType="decimal-pad"
                          placeholder="0"
                          placeholderTextColor="#475569"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <ReadOnlyField label="UOM" value={draft.uom} />
                      </View>
                    </View>

                    <View style={styles.twoCol}>
                      <View style={{ flex: 1 }}>
                        <ReadOnlyField label={`Price List Rate (${currency})`} value={money(draft.priceListRate)} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <FieldLabel label="Discount (%)" />
                        <TextInput
                          style={[fieldStyles.textInput, !draft.priceListRate && fieldStyles.readOnlyInput]}
                          value={draft.discount}
                          onChangeText={setDraftDiscount}
                          editable={!!draft.priceListRate}
                          keyboardType="decimal-pad"
                          placeholder="0"
                          placeholderTextColor="#475569"
                        />
                      </View>
                    </View>

                    <View style={styles.twoCol}>
                      <View style={{ flex: 1 }}>
                        <FieldLabel label={`Rate (${currency})`} required />
                        <TextInput
                          style={fieldStyles.textInput}
                          value={draft.rate}
                          onChangeText={setDraftRate}
                          keyboardType="decimal-pad"
                          placeholder="0.00"
                          placeholderTextColor="#475569"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <ReadOnlyField label={`Amount (${currency})`} value={money(round2(draftQty * draftRate))} />
                      </View>
                    </View>

                    {!draft.priceListRate && (
                      <Text style={styles.warningText}>
                        No Item Price for this item in Price List "{priceList}". Enter the rate manually.
                      </Text>
                    )}
                    {draftDiscount > 100 && <Text style={styles.warningText}>Discount cannot be more than 100%.</Text>}
                  </>
                ) : null}
              </ScrollView>

              <View style={styles.sheetActions}>
                {editingIdx !== null && (
                  <TouchableOpacity style={styles.deleteBtn} onPress={deleteItem}>
                    <Ionicons name="trash-outline" size={16} color="#ef4444" style={{ marginRight: 4 }} />
                    <Text style={styles.deleteBtnText}>Delete</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1 }, (!isDraftValid || loadingItem) && styles.btnDisabled]}
                  onPress={saveItem}
                  disabled={!isDraftValid || loadingItem}
                >
                  <Text style={styles.primaryBtnText}>{editingIdx === null ? 'Add Item' : 'Update Item'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </Modal>
  );
};

const TotalRow: React.FC<{ label: string; value: string; strong?: boolean }> = ({ label, value, strong }) => (
  <View style={styles.totalRow}>
    <Text style={[styles.totalLabel, strong && styles.totalStrong]}>{label}</Text>
    <Text style={[styles.totalValue, strong && styles.totalStrong]}>{value}</Text>
  </View>
);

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
  modalSubtitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#f59e0b',
    marginTop: 2,
  },
  modalSubtitleDraft: {
    color: '#ef4444',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: '#1e293b',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#090d16',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    paddingHorizontal: 12,
  },
  tabBtn: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: {
    borderBottomColor: '#10b981',
  },
  tabBtnText: {
    color: '#64748b',
    fontSize: 14,
    fontWeight: '600',
  },
  tabBtnTextActive: {
    color: '#ffffff',
    fontWeight: '800',
  },
  modalBody: {
    padding: 20,
    paddingBottom: 40,
  },
  sectionHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: '#e2e8f0',
    marginTop: 28,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  hintText: {
    color: '#64748b',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
  },
  warningText: {
    color: '#f59e0b',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
  },
  requiredStar: {
    color: '#ef4444',
  },
  tableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  addBtnText: {
    color: '#10b981',
    fontWeight: '700',
    fontSize: 12.5,
  },
  emptyTable: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#334155',
    borderRadius: 10,
    alignItems: 'center',
    paddingVertical: 22,
  },
  emptyTableText: {
    color: '#94a3b8',
    fontSize: 13.5,
    fontWeight: '600',
  },
  emptyTableHint: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 4,
  },
  table: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  rowIdx: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '700',
    width: 18,
  },
  tableRowTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  tableRowSub: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 3,
  },
  tableRowAmount: {
    color: '#e2e8f0',
    fontSize: 14,
    fontWeight: '700',
  },
  totalsCard: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginTop: 10,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  totalLabel: {
    color: '#94a3b8',
    fontSize: 13,
  },
  totalValue: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '600',
  },
  totalStrong: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  termsInput: {
    minHeight: 160,
    textAlignVertical: 'top',
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    backgroundColor: '#090d16',
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: '#e2e8f0',
    fontWeight: '700',
    fontSize: 15,
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: '#10b981',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnBlocked: {
    backgroundColor: '#7f1d1d',
  },
  primaryBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 15,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  sheet: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 32,
  },
  sheetTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  sheetActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ef4444',
    borderRadius: 10,
    paddingHorizontal: 16,
  },
  deleteBtnText: {
    color: '#ef4444',
    fontWeight: '700',
  },
});
