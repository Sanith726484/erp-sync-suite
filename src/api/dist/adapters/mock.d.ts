import { ErpAdapter } from './base';
import { Customer, Product, Order, LinkOption, SalesOrderDefaults, SalesOrderItemQuery, SalesOrderItemDetails, GpsLog, Visit, CompanyBranding, UserProfile, AttendanceLog, ExpenseClaim, EmployeeAdvance, ExpenseClaimDefaults, LeaveBalance, LeaveApplication, Holiday, LeaveApplicationDefaults, LeaveDaysQuery, NearbyDealersResult, NetworkPartyInput } from '../types';
export declare class MockAdapter implements ErpAdapter {
    private getStorageItem;
    private setStorageItem;
    private calculateDistance;
    private currentUsername;
    testConnection(): Promise<boolean>;
    login(username: string, _password?: string): Promise<{
        token: string;
        username: string;
    }>;
    getLoggedUser(): Promise<string>;
    getUserProfile(username: string): Promise<UserProfile>;
    createNetworkParty(input: NetworkPartyInput): Promise<Customer>;
    getCustomers(): Promise<Customer[]>;
    getNearbyDealers(lat: number, lng: number, radiusKm?: number): Promise<NearbyDealersResult>;
    getProducts(): Promise<Product[]>;
    searchLink(doctype: string, txt: string): Promise<LinkOption[]>;
    getSalesOrderDefaults(customer: string): Promise<SalesOrderDefaults>;
    getSalesOrderItemDetails(query: SalesOrderItemQuery): Promise<SalesOrderItemDetails>;
    getOrders(user?: string): Promise<Order[]>;
    createOrder(order: Order): Promise<Order>;
    updateOrder(id: string, order: Order): Promise<Order>;
    submitOrder(id: string): Promise<Order>;
    saveGpsLocation(lat: number, lng: number, user: string): Promise<{
        status: string;
        reason?: string;
    }>;
    getGpsLocationLogs(user: string, dateISO: string): Promise<GpsLog[]>;
    checkInVisit(visit: Omit<Visit, 'status' | 'id'>): Promise<Visit>;
    checkOutVisit(visitId: string, description: string, lat?: number, lng?: number): Promise<Visit>;
    getActiveVisit(user: string): Promise<Visit | null>;
    getVisits(user: string, dateISO: string): Promise<Visit[]>;
    checkInAttendance(lat: number, lng: number, user: string): Promise<AttendanceLog>;
    checkOutAttendance(lat: number, lng: number, user: string): Promise<AttendanceLog>;
    getTodayAttendanceStatus(user: string): Promise<AttendanceLog | null>;
    getExpenseClaimTypes(): Promise<string[]>;
    getLeaveBalances(_user: string): Promise<LeaveBalance[]>;
    getLeaveApplications(user: string): Promise<LeaveApplication[]>;
    getHolidays(_user: string): Promise<Holiday[]>;
    getLeaveApplicationDefaults(user: string, _date: string): Promise<LeaveApplicationDefaults>;
    getLeaveDays(_user: string, query: LeaveDaysQuery): Promise<{
        totalLeaveDays: number;
        leaveBalance: number;
    }>;
    createLeaveApplication(application: Omit<LeaveApplication, 'id' | 'status'>, user: string): Promise<LeaveApplication>;
    getExpenseClaimDefaults(user: string, _postingDate: string): Promise<ExpenseClaimDefaults>;
    getExpenseClaims(user: string): Promise<ExpenseClaim[]>;
    createExpenseClaim(claim: Omit<ExpenseClaim, 'id' | 'approvalStatus' | 'totalClaimedAmount'>, user: string): Promise<ExpenseClaim>;
    getEmployeeAdvances(_user: string): Promise<EmployeeAdvance[]>;
    getCompanyBranding(companyName?: string): Promise<CompanyBranding>;
    getDocTypeMeta(doctype: string): Promise<any>;
    getBranches(): Promise<string[]>;
    getStates(): Promise<string[]>;
}
