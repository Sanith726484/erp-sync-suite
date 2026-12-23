import { Customer, Product, Order, CustomerCreditStatus, LinkOption, SalesOrderDefaults, SalesOrderItemQuery, SalesOrderItemDetails, GpsLog, Visit, CompanyBranding, UserProfile, AttendanceLog, ExpenseClaim, EmployeeAdvance, ExpenseClaimDefaults, LeaveBalance, LeaveApplication, Holiday, LeaveApplicationDefaults, LeaveDaysQuery, NearbyDealersResult, NetworkPartyInput } from '../types';

export interface ErpAdapter {
  testConnection(): Promise<boolean>;
  login(username: string, password?: string): Promise<{ token: string; username: string }>;
  getLoggedUser(): Promise<string>;
  getUserProfile(username: string): Promise<UserProfile>;
  
  getCustomers(): Promise<Customer[]>;
  getProducts(): Promise<Product[]>;
  // Registers a sub-dealer or farmer (a Customer in that Customer Group).
  createNetworkParty?(input: NetworkPartyInput): Promise<Customer>;
  // Server applies the Zone rule: only dealers in the caller's Zones, inside the Zone circle, within radiusKm.
  getNearbyDealers?(lat: number, lng: number, radiusKm?: number): Promise<NearbyDealersResult>;
  
  getOrders(user?: string): Promise<Order[]>;
  createOrder(order: Order): Promise<Order>;
  // Draft workflow, as in ERPNext: createOrder saves a Draft, updateOrder edits it, submitOrder submits it.
  updateOrder?(id: string, order: Order): Promise<Order>;
  submitOrder?(id: string): Promise<Order>;
  // null when the server has no credit check (or it could not be reached); submission is still enforced server-side.
  getCustomerCreditStatus?(customer: string, orderAmount: number, company?: string): Promise<CustomerCreditStatus | null>;

  // Sales Order form, mirroring the ERPNext desk form: Link-field search, party defaults, item details.
  searchLink?(doctype: string, txt: string, filters?: Record<string, unknown>): Promise<LinkOption[]>;
  getSalesOrderDefaults?(customer: string, transactionDate: string): Promise<SalesOrderDefaults>;
  getSalesOrderItemDetails?(query: SalesOrderItemQuery): Promise<SalesOrderItemDetails>;
  
  saveGpsLocation(lat: number, lng: number, user: string): Promise<{ status: string; reason?: string }>;
  getGpsLocationLogs(user: string, dateISO: string): Promise<GpsLog[]>;
  
  checkInVisit(visit: Omit<Visit, 'status' | 'id'>): Promise<Visit>;
  checkOutVisit(visitId: string, description: string, lat?: number, lng?: number): Promise<Visit>;
  getActiveVisit(user: string): Promise<Visit | null>;
  getVisits(user: string, dateISO?: string): Promise<Visit[]>;
  
  checkInAttendance(lat: number, lng: number, user: string): Promise<AttendanceLog>;
  checkOutAttendance(lat: number, lng: number, user: string): Promise<AttendanceLog>;
  getTodayAttendanceStatus(user: string): Promise<AttendanceLog | null>;

  getExpenseClaimTypes(): Promise<string[]>;
  getExpenseClaims(user: string): Promise<ExpenseClaim[]>;
  getExpenseClaimDefaults(user: string, postingDate: string): Promise<ExpenseClaimDefaults>;
  createExpenseClaim(claim: Omit<ExpenseClaim, 'id' | 'approvalStatus' | 'totalClaimedAmount'>, user: string): Promise<ExpenseClaim>;
  getEmployeeAdvances(user: string): Promise<EmployeeAdvance[]>;

  getLeaveBalances(user: string): Promise<LeaveBalance[]>;
  getLeaveApplications(user: string): Promise<LeaveApplication[]>;
  getHolidays(user: string): Promise<Holiday[]>;
  getLeaveApplicationDefaults(user: string, date: string): Promise<LeaveApplicationDefaults>;
  getLeaveDays(user: string, query: LeaveDaysQuery): Promise<{ totalLeaveDays: number; leaveBalance: number }>;
  createLeaveApplication(application: Omit<LeaveApplication, 'id' | 'status'>, user: string): Promise<LeaveApplication>;

  getBranches?(): Promise<string[]>;
  getStates?(): Promise<string[]>;
  getCompanyBranding(companyName?: string): Promise<CompanyBranding>;
  getDocTypeMeta?(doctype: string): Promise<any>;
}
