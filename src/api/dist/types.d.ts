export declare const DEFAULT_ERP_HOST = "https://suntek-dev.m.frappe.cloud";
export interface ErpConnectionConfig {
    host: string;
    username?: string;
    password?: string;
    apiKey?: string;
    apiSecret?: string;
    mode: 'frappe' | 'mock';
    gpsInterval?: number;
}
export declare const DEFAULT_ERP_CONFIG: ErpConnectionConfig;
export interface Customer {
    id: string;
    name: string;
    mobile?: string;
    email?: string;
    latitude?: number;
    longitude?: number;
}
export type NetworkPartyKind = 'Sub Dealer' | 'Farmer';
export interface NetworkPartyInput {
    kind: NetworkPartyKind;
    name: string;
    mobile: string;
    email?: string;
    village?: string;
    district?: string;
    state?: string;
    parentDealer?: string;
    landAcres?: number;
    crops?: string;
    latitude?: number;
    longitude?: number;
}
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
export interface LinkOption {
    value: string;
    label?: string;
    description?: string;
}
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
