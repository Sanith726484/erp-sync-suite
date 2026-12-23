export const DEFAULT_ERP_HOST = 'https://suntek-dev.m.frappe.cloud';

export interface ErpConnectionConfig {
  host: string;
  username?: string;
  password?: string;
  apiKey?: string;
  apiSecret?: string;
  mode: 'frappe' | 'mock';
  gpsInterval?: number;
}

export const DEFAULT_ERP_CONFIG: ErpConnectionConfig = {
  host: DEFAULT_ERP_HOST,
  mode: 'frappe',
  gpsInterval: 900,
};

export interface Customer {
  id: string;
  name: string;
  mobile?: string;
  email?: string;
  latitude?: number;
  longitude?: number;
}

// Sub-dealers and farmers are stored as Customers, told apart by Customer Group.
export type NetworkPartyKind = 'Sub Dealer' | 'Farmer';

export interface NetworkPartyInput {
  kind: NetworkPartyKind;
  name: string;
  mobile: string;
  email?: string;
  village?: string;
  district?: string;
  state?: string;
  // Dealer (Customer id) a sub-dealer reports to, or the dealer that serves a farmer.
  parentDealer?: string;
  // Farmers only
  landAcres?: number;
  crops?: string;
  latitude?: number;
  longitude?: number;
}

// A Territory with a Zone circle (dhanacrop_erp Territory.zone_center + zone_radius_km).
export interface SalesZone {
  name: string;
  territoryName: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
}

export interface NearbyDealer extends Customer {
  territory: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
}

// Dealers inside the salesperson's own Zones that are also within radiusKm of where they stand.
export interface NearbyDealersResult {
  salesPerson: string | null;
  radiusKm: number;
  zones: SalesZone[];
  dealers: NearbyDealer[];
}

export interface Product {
  id: string;
  name: string;
  rate: number;
  description?: string;
}

export interface OrderItem {
  itemCode: string;
  itemName: string;
  qty: number;
  rate: number;
  amount: number;
  uom?: string;
  conversionFactor?: number;
  priceListRate?: number;
  discountPercentage?: number;
  deliveryDate?: string;
}

export type SalesOrderType = 'Sales' | 'Maintenance' | 'Shopping Cart';

export interface Order {
  id?: string;
  customer: string;
  customerName?: string;
  company?: string;
  orderType?: SalesOrderType;
  transactionDate: string;
  deliveryDate?: string;
  poNo?: string;
  sellingPriceList?: string;
  terms?: string;
  totalQty?: number;
  netTotal?: number;
  roundedTotal?: number;
  branch?: string;
  state?: string;
  loanApproved?: string;
  typeOfProperty?: string;
  notes?: string;
  items: OrderItem[];
  grandTotal: number;
  status?: string;
  docstatus?: 0 | 1;
  currency?: string;
  baseCurrency?: string;
  baseGrandTotal?: number;
}

// A row from a Frappe Link-field search (frappe.desk.search.search_link).
export interface LinkOption {
  value: string;
  label?: string;
  description?: string;
}

// What ERPNext fills in on a new Sales Order once the customer is chosen
// (erpnext.accounts.party.get_party_details).
export interface SalesOrderDefaults {
  company: string;
  currency: string;
  customerName?: string;
  territory?: string;
  sellingPriceList?: string;
  priceListCurrency?: string;
}

export interface SalesOrderItemQuery {
  itemCode: string;
  customer: string;
  company: string;
  sellingPriceList: string;
  currency: string;
  qty: number;
  transactionDate: string;
  orderType?: SalesOrderType;
}

// Item row values ERPNext fills in when an item is picked (erpnext.stock.get_item_details).
export interface SalesOrderItemDetails {
  itemCode: string;
  itemName: string;
  description?: string;
  uom: string;
  stockUom?: string;
  conversionFactor: number;
  priceListRate: number;
  discountPercentage: number;
  rate: number;
}

// Customer's Credit Limit / Overdue Limit position for a new Sales Order (dhanacrop_erp
// get_sales_order_credit_status). Amounts are in company currency.
export interface CustomerCreditStatus {
  company?: string;
  currency: string;
  creditLimit: number;
  outstanding: number;
  orderAmount: number;
  projectedOutstanding: number;
  creditExceeded: boolean;
  canOverrideCredit: boolean;
  overdueLimit: number;
  overdueAmount: number;
  overdueExceeded: boolean;
  canOverrideOverdue: boolean;
}

export interface GpsLog {
  id?: string;
  user: string;
  latitude: number;
  longitude: number;
  timestamp: string;
  distanceFromPrevious?: number | string;
}

export interface Visit {
  id?: string;
  customer: string;
  visitType: string;
  date: string;
  time: string;
  latitude?: number;
  longitude?: number;
  description?: string;
  status: 'Checked In' | 'Checked Out';
}

export interface CompanyBranding {
  companyName: string;
  logoUrl?: string;
  appIconUrl?: string;
  splashScreenUrl?: string;
  defaultCurrency?: string;
}

export interface AttendanceLog {
  id?: string;
  employee: string;
  logType: 'IN' | 'OUT';
  time: string;
  latitude?: number;
  longitude?: number;
}

export interface UserProfile {
  username: string;
  fullName: string;
  email: string;
  userImage?: string;
  mobileNo?: string;
  roleProfile?: string;
  userType?: string;
  timeZone?: string;
}


export interface ExpenseClaimItem {
  expenseType: string;
  expenseDate: string;
  amount: number;
  sanctionedAmount?: number;
  description?: string;
}

export interface ExpenseClaim {
  id?: string;
  employee?: string;
  postingDate: string;
  expenses: ExpenseClaimItem[];
  totalClaimedAmount: number;
  totalSanctionedAmount?: number;
  approvalStatus: 'Draft' | 'Approved' | 'Rejected';
  status?: string;
  docstatus?: 0 | 1 | 2;
  remark?: string;
  expenseApprover?: string;
  currency?: string;
  exchangeRate?: number;
  costCenter?: string;
  payableAccount?: string;
}

export interface Approver {
  id: string;
  fullName?: string;
}

// Values the HRMS PWA pre-fills before showing a new Expense Claim form.
export interface ExpenseClaimDefaults {
  employee: string;
  employeeName?: string;
  company: string;
  currency?: string;
  companyCurrency?: string;
  exchangeRate: number;
  expenseApprover?: string;
  approvers: Approver[];
  approverMandatory: boolean;
  costCenter?: string;
  payableAccount?: string;
}

export interface EmployeeAdvance {
  id: string;
  purpose: string;
  postingDate: string;
  advanceAmount: number;
  paidAmount: number;
  claimedAmount: number;
  returnAmount: number;
  balanceAmount: number;
  status?: string;
}

export interface LeaveBalance {
  leaveType: string;
  allocatedLeaves: number;
  balanceLeaves: number;
}

export interface LeaveApplication {
  id?: string;
  employee?: string;
  leaveType: string;
  fromDate: string;
  toDate: string;
  halfDay?: boolean;
  halfDayDate?: string;
  totalLeaveDays?: number;
  leaveBalance?: number;
  description?: string;
  leaveApprover?: string;
  postingDate?: string;
  status?: 'Open' | 'Approved' | 'Rejected' | 'Cancelled';
  docstatus?: 0 | 1 | 2;
}

export interface Holiday {
  date: string;
  description: string;
}

// Values the HRMS PWA pre-fills before showing a new Leave Application form.
export interface LeaveApplicationDefaults {
  employee: string;
  employeeName?: string;
  company?: string;
  leaveTypes: string[];
  leaveApprover?: string;
  approvers: Approver[];
  approverMandatory: boolean;
}

export interface LeaveDaysQuery {
  leaveType: string;
  fromDate: string;
  toDate: string;
  halfDay?: boolean;
  halfDayDate?: string;
}
