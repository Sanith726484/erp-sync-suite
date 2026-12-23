import { ErpAdapter } from './base';
import { Customer, Product, Order, LinkOption, SalesOrderDefaults, SalesOrderItemQuery, SalesOrderItemDetails, GpsLog, Visit, CompanyBranding, UserProfile, AttendanceLog, ExpenseClaim, EmployeeAdvance, ExpenseClaimDefaults, LeaveBalance, LeaveApplication, Holiday, LeaveApplicationDefaults, LeaveDaysQuery, NearbyDealersResult, SalesZone, NetworkPartyInput } from '../types';

export class MockAdapter implements ErpAdapter {
  private getStorageItem<T>(key: string, defaultValue: T): T {
    if (typeof window === 'undefined') return defaultValue;
    const value = localStorage.getItem(key);
    if (!value) return defaultValue;
    try {
      return JSON.parse(value);
    } catch {
      return defaultValue;
    }
  }

  private setStorageItem<T>(key: string, value: T): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  }

  // Helper distance calculator (Haversine formula)
  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Radius of the Earth in km
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distance in km
  }

  private currentUsername: string = 'MockSalesUser';

  async testConnection(): Promise<boolean> {
    return new Promise(resolve => setTimeout(() => resolve(true), 500));
  }

  async login(username: string, _password?: string): Promise<{ token: string; username: string }> {
    this.currentUsername = username || 'MockSalesUser';
    return { token: 'mock_token_123', username: this.currentUsername };
  }

  async getLoggedUser(): Promise<string> {
    return this.currentUsername;
  }

  async getUserProfile(username: string): Promise<UserProfile> {
    const user = username || this.currentUsername;
    const namePart = user.includes('@') ? user.split('@')[0] : user;
    const fullName = namePart
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[._-]/g, ' ')
      .split(' ')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');

    return {
      username: user,
      fullName: fullName || 'Mock Sales User',
      email: user.includes('@') ? user : `${user.toLowerCase()}@erpnext.com`,
    };
  }

  async createNetworkParty(input: NetworkPartyInput): Promise<Customer> {
    const customers = await this.getCustomers();
    const created: Customer = { id: `CUST-${String(customers.length + 1).padStart(3, '0')}`, name: input.name, mobile: input.mobile, email: input.email };
    this.setStorageItem('mock_customers', [...customers, created]);
    return created;
  }

  async getCustomers(): Promise<Customer[]> {
    const defaultCustomers: Customer[] = [
      { id: 'CUST-001', name: 'John Doe Enterprise', mobile: '9876543210', email: 'john@doe.com' },
      { id: 'CUST-002', name: 'Apex Builders', mobile: '8765432109', email: 'contact@apex.com' },
      { id: 'CUST-003', name: 'Greenwood Resort', mobile: '7654321098', email: 'stay@greenwood.com' },
      { id: 'CUST-004', name: 'Metro Hospitals', mobile: '6543210987', email: 'info@metrohospitals.org' },
    ];
    
    const customers = this.getStorageItem<Customer[]>('mock_customers', defaultCustomers);
    this.setStorageItem('mock_customers', customers);
    return customers;
  }

  async getNearbyDealers(lat: number, lng: number, radiusKm: number = 5): Promise<NearbyDealersResult> {
    // Mirrors dhanacrop_erp get_nearby_dealers: in one of my Zones, inside its circle, within radiusKm of me.
    const zones: SalesZone[] = [
      { name: 'Hyderabad Central', territoryName: 'Hyderabad Central', latitude: 17.385, longitude: 78.4867, radiusKm: 10 },
    ];
    const dealers = [
      { id: 'CUST-001', name: 'John Doe Enterprise', territory: 'Hyderabad Central', latitude: 17.403, longitude: 78.4867 },
      { id: 'CUST-002', name: 'Apex Builders', territory: 'Hyderabad Central', latitude: 17.367, longitude: 78.505 },
      { id: 'CUST-003', name: 'Greenwood Resort', territory: 'Hyderabad Central', latitude: 17.484, longitude: 78.4867 }, // outside the 10 km circle
      { id: 'CUST-004', name: 'Metro Hospitals', territory: 'Secunderabad', latitude: 17.394, longitude: 78.4867 }, // not my Zone
    ];
    const zoneByName = new Map(zones.map(z => [z.name, z]));
    return {
      salesPerson: 'Mock Sales Person',
      radiusKm,
      zones,
      dealers: dealers
        .filter(d => {
          const zone = zoneByName.get(d.territory);
          return zone && this.calculateDistance(d.latitude, d.longitude, zone.latitude, zone.longitude) <= zone.radiusKm;
        })
        .map(d => ({ ...d, distanceKm: this.calculateDistance(lat, lng, d.latitude, d.longitude) }))
        .filter(d => d.distanceKm <= radiusKm)
        .sort((a, b) => a.distanceKm - b.distanceKm),
    };
  }

  async getProducts(): Promise<Product[]> {
    const defaultProducts: Product[] = [
      { id: 'ITEM-SOLAR-500W', name: 'Erpnext Mono Perc Solar Panel 500W', rate: 150.00, description: 'High-efficiency monocrystalline PV panel' },
      { id: 'ITEM-INV-5KW', name: 'Erpnext Grid-Tied Inverter 5kW', rate: 450.00, description: 'Single-phase smart string solar inverter' },
      { id: 'ITEM-INV-10KW', name: 'Erpnext Grid-Tied Inverter 10kW', rate: 850.00, description: 'Three-phase smart string solar inverter' },
      { id: 'ITEM-CABLE-DC', name: 'Solar DC Cable 4 Sq.mm (Mtr)', rate: 1.20, description: 'UV resistant cross-linked solar cable' },
      { id: 'ITEM-STRUCTURE-GI', name: 'Galvanized Mounting Structure 4-Panel', rate: 80.00, description: 'HDG structure for rooftop mounting' },
    ];
    return defaultProducts;
  }

  async searchLink(doctype: string, txt: string): Promise<LinkOption[]> {
    const q = txt.trim().toLowerCase();
    const match = (...fields: (string | undefined)[]) => !q || fields.some(f => (f || '').toLowerCase().includes(q));
    if (doctype === 'Customer') {
      return (await this.getCustomers())
        .filter(c => match(c.id, c.name))
        .map(c => ({ value: c.id, label: c.name !== c.id ? c.name : undefined, description: c.mobile }));
    }
    if (doctype === 'Item') {
      return (await this.getProducts())
        .filter(p => match(p.id, p.name, p.description))
        .map(p => ({ value: p.id, label: p.name, description: p.description }));
    }
    if (doctype === 'Price List') {
      return ['Standard Selling', 'Wholesale'].filter(n => match(n)).map(n => ({ value: n, description: 'INR' }));
    }
    return [];
  }

  async getSalesOrderDefaults(customer: string): Promise<SalesOrderDefaults> {
    const match = (await this.getCustomers()).find(c => c.id === customer);
    return {
      company: 'Mock Company',
      currency: 'INR',
      customerName: match?.name || customer,
      territory: 'All Territories',
      sellingPriceList: 'Standard Selling',
      priceListCurrency: 'INR',
    };
  }

  async getSalesOrderItemDetails(query: SalesOrderItemQuery): Promise<SalesOrderItemDetails> {
    const product = (await this.getProducts()).find(p => p.id === query.itemCode);
    const priceListRate = (product?.rate || 0) * (query.sellingPriceList === 'Wholesale' ? 0.9 : 1);
    return {
      itemCode: query.itemCode,
      itemName: product?.name || query.itemCode,
      description: product?.description,
      uom: 'Nos',
      stockUom: 'Nos',
      conversionFactor: 1,
      priceListRate,
      discountPercentage: 0,
      rate: priceListRate,
    };
  }

  async getOrders(user?: string): Promise<Order[]> {
    const orders = this.getStorageItem<Order[]>('mock_orders', []);
    return orders;
  }

  async createOrder(order: Order): Promise<Order> {
    const orders = this.getStorageItem<Order[]>('mock_orders', []);
    const currency = order.currency || (Math.random() > 0.5 ? 'USD' : 'INR');
    const grandTotal = order.grandTotal;
    const baseGrandTotal = currency === 'INR' ? grandTotal : grandTotal * 84; // mock rate
    
    const newOrder: Order = {
      ...order,
      id: `SO-MOCK-${Math.floor(10000 + Math.random() * 90000)}`,
      status: 'Draft',
      docstatus: 0,
      currency,
      baseCurrency: 'INR',
      baseGrandTotal,
    };
    orders.unshift(newOrder);
    this.setStorageItem('mock_orders', orders);
    return newOrder;
  }

  async updateOrder(id: string, order: Order): Promise<Order> {
    const orders = this.getStorageItem<Order[]>('mock_orders', []);
    const idx = orders.findIndex(o => o.id === id);
    if (idx < 0) throw new Error(`Sales Order ${id} not found`);
    if (orders[idx].docstatus === 1) throw new Error('Cannot edit a submitted Sales Order');
    orders[idx] = { ...orders[idx], ...order, id, status: 'Draft', docstatus: 0 };
    this.setStorageItem('mock_orders', orders);
    return orders[idx];
  }

  async submitOrder(id: string): Promise<Order> {
    const orders = this.getStorageItem<Order[]>('mock_orders', []);
    const idx = orders.findIndex(o => o.id === id);
    if (idx < 0) throw new Error(`Sales Order ${id} not found`);
    orders[idx] = { ...orders[idx], status: 'To Deliver and Bill', docstatus: 1 };
    this.setStorageItem('mock_orders', orders);
    return orders[idx];
  }

  async saveGpsLocation(lat: number, lng: number, user: string): Promise<{ status: string; reason?: string }> {
    const logs = this.getStorageItem<GpsLog[]>('mock_gps_logs', []);
    const todayISO = new Date().toISOString().slice(0, 10);
    const userLogs = logs.filter(l => l.user === user && l.timestamp.startsWith(todayISO));
    
    let dist = '—';
    if (userLogs.length > 0) {
      const prev = userLogs[userLogs.length - 1];
      const d = this.calculateDistance(prev.latitude, prev.longitude, lat, lng);
      dist = d.toFixed(3); // distance in km, 3 decimal places
    }

    const newLog: GpsLog = {
      id: `LOG-${Math.floor(100000 + Math.random() * 900000)}`,
      user,
      latitude: lat,
      longitude: lng,
      timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
      distanceFromPrevious: dist,
    };

    logs.push(newLog);
    this.setStorageItem('mock_gps_logs', logs);
    return { status: 'success' };
  }

  async getGpsLocationLogs(user: string, dateISO: string): Promise<GpsLog[]> {
    const logs = this.getStorageItem<GpsLog[]>('mock_gps_logs', []);
    return logs.filter(log => log.user === user && log.timestamp.startsWith(dateISO));
  }

  async checkInVisit(visit: Omit<Visit, 'status' | 'id'>): Promise<Visit> {
    const visits = this.getStorageItem<Visit[]>('mock_visits', []);
    const newVisit: Visit = {
      ...visit,
      id: `VST-${Math.floor(10000 + Math.random() * 90000)}`,
      status: 'Checked In',
    };
    visits.unshift(newVisit);
    this.setStorageItem('mock_visits', visits);
    return newVisit;
  }

  async checkOutVisit(visitId: string, description: string, lat?: number, lng?: number): Promise<Visit> {
    const visits = this.getStorageItem<Visit[]>('mock_visits', []);
    const idx = visits.findIndex(v => v.id === visitId);
    if (idx === -1) throw new Error('Visit not found');
    
    visits[idx] = {
      ...visits[idx],
      status: 'Checked Out',
      description: description || visits[idx].description,
      ...(lat !== undefined ? { latitude: lat } : {}), // Update with latest checkout location
      ...(lng !== undefined ? { longitude: lng } : {}),
    };
    this.setStorageItem('mock_visits', visits);
    return visits[idx];
  }

  async getActiveVisit(user: string): Promise<Visit | null> {
    const visits = this.getStorageItem<Visit[]>('mock_visits', []);
    // Search active visit for the user
    // In mock, we assume the creator is the user (or we match field)
    const active = visits.find(v => v.status === 'Checked In');
    return active || null;
  }

  async getVisits(user: string, dateISO: string): Promise<Visit[]> {
    const visits = this.getStorageItem<Visit[]>('mock_visits', []);
    return visits.filter(v => v.date === dateISO);
  }

  async checkInAttendance(lat: number, lng: number, user: string): Promise<AttendanceLog> {
    const logs = this.getStorageItem<AttendanceLog[]>('mock_attendance_logs', []);
    const newLog: AttendanceLog = {
      id: `EC-MOCK-${Math.floor(10000 + Math.random() * 90000)}`,
      employee: user || this.currentUsername,
      logType: 'IN',
      time: new Date().toISOString().slice(0, 19).replace('T', ' '),
      latitude: lat,
      longitude: lng,
    };
    logs.push(newLog);
    this.setStorageItem('mock_attendance_logs', logs);
    return newLog;
  }

  async checkOutAttendance(lat: number, lng: number, user: string): Promise<AttendanceLog> {
    const logs = this.getStorageItem<AttendanceLog[]>('mock_attendance_logs', []);
    const newLog: AttendanceLog = {
      id: `EC-MOCK-${Math.floor(10000 + Math.random() * 90000)}`,
      employee: user || this.currentUsername,
      logType: 'OUT',
      time: new Date().toISOString().slice(0, 19).replace('T', ' '),
      latitude: lat,
      longitude: lng,
    };
    logs.push(newLog);
    this.setStorageItem('mock_attendance_logs', logs);
    return newLog;
  }

  async getTodayAttendanceStatus(user: string): Promise<AttendanceLog | null> {
    const logs = this.getStorageItem<AttendanceLog[]>('mock_attendance_logs', []);
    const todayISO = new Date().toISOString().slice(0, 10);
    const userLogs = logs
      .filter(l => l.employee === (user || this.currentUsername) && l.time.startsWith(todayISO))
      .sort((a, b) => b.time.localeCompare(a.time));
    return userLogs[0] || null;
  }

  async getExpenseClaimTypes(): Promise<string[]> {
    return ['Calls', 'Food', 'Medical', 'Others', 'Travel'];
  }

  async getLeaveBalances(_user: string): Promise<LeaveBalance[]> {
    return [
      { leaveType: 'Casual Leave', allocatedLeaves: 12, balanceLeaves: 9 },
      { leaveType: 'Sick Leave', allocatedLeaves: 6, balanceLeaves: 6 },
    ];
  }

  async getLeaveApplications(user: string): Promise<LeaveApplication[]> {
    const applications = this.getStorageItem<LeaveApplication[]>('mock_leave_applications', []);
    return applications
      .filter(a => a.employee === (user || this.currentUsername))
      .sort((a, b) => (b.postingDate || '').localeCompare(a.postingDate || ''));
  }

  async getHolidays(_user: string): Promise<Holiday[]> {
    const year = new Date().getFullYear();
    return [
      { date: `${year}-01-26`, description: 'Republic Day' },
      { date: `${year}-08-15`, description: 'Independence Day' },
      { date: `${year}-10-02`, description: 'Gandhi Jayanti' },
      { date: `${year}-12-25`, description: 'Christmas' },
    ];
  }

  async getLeaveApplicationDefaults(user: string, _date: string): Promise<LeaveApplicationDefaults> {
    return {
      employee: user || this.currentUsername,
      employeeName: user || this.currentUsername,
      company: 'Suntek Energy Systems Pvt. Ltd.',
      leaveTypes: ['Casual Leave', 'Sick Leave', 'Leave Without Pay'],
      leaveApprover: 'manager@example.com',
      approvers: [{ id: 'manager@example.com', fullName: 'Mock Manager' }],
      approverMandatory: false,
    };
  }

  async getLeaveDays(_user: string, query: LeaveDaysQuery): Promise<{ totalLeaveDays: number; leaveBalance: number }> {
    const from = new Date(`${query.fromDate}T00:00:00`).getTime();
    const to = new Date(`${query.toDate}T00:00:00`).getTime();
    const days = Math.max(0, Math.round((to - from) / 86400000) + 1);
    const balance = (await this.getLeaveBalances(_user)).find(b => b.leaveType === query.leaveType);
    return {
      totalLeaveDays: query.halfDay ? (days === 1 ? 0.5 : days - 0.5) : days,
      leaveBalance: balance?.balanceLeaves || 0,
    };
  }

  async createLeaveApplication(application: Omit<LeaveApplication, 'id' | 'status'>, user: string): Promise<LeaveApplication> {
    const applications = this.getStorageItem<LeaveApplication[]>('mock_leave_applications', []);
    const newApplication: LeaveApplication = {
      ...application,
      id: `HR-LAP-MOCK-${Math.floor(10000 + Math.random() * 90000)}`,
      employee: user || this.currentUsername,
      status: 'Open',
      docstatus: 0,
    };
    applications.push(newApplication);
    this.setStorageItem('mock_leave_applications', applications);
    return newApplication;
  }

  async getExpenseClaimDefaults(user: string, _postingDate: string): Promise<ExpenseClaimDefaults> {
    return {
      employee: user || this.currentUsername,
      employeeName: user || this.currentUsername,
      company: 'Suntek Energy Systems Pvt. Ltd.',
      currency: 'INR',
      companyCurrency: 'INR',
      exchangeRate: 1,
      expenseApprover: 'manager@example.com',
      approvers: [{ id: 'manager@example.com', fullName: 'Mock Manager' }],
      approverMandatory: false,
      costCenter: 'Main - MOCK',
      payableAccount: 'Creditors - MOCK',
    };
  }

  async getExpenseClaims(user: string): Promise<ExpenseClaim[]> {
    const claims = this.getStorageItem<ExpenseClaim[]>('mock_expense_claims', []);
    return claims
      .filter(c => c.employee === (user || this.currentUsername))
      .sort((a, b) => b.postingDate.localeCompare(a.postingDate));
  }

  async createExpenseClaim(claim: Omit<ExpenseClaim, 'id' | 'approvalStatus' | 'totalClaimedAmount'>, user: string): Promise<ExpenseClaim> {
    const claims = this.getStorageItem<ExpenseClaim[]>('mock_expense_claims', []);
    const total = claim.expenses.reduce((sum, e) => sum + e.amount, 0);
    const newClaim: ExpenseClaim = {
      ...claim,
      id: `HR-EXP-MOCK-${Math.floor(10000 + Math.random() * 90000)}`,
      employee: user || this.currentUsername,
      totalClaimedAmount: total,
      totalSanctionedAmount: total,
      approvalStatus: 'Draft',
      status: 'Draft',
      docstatus: 0,
    };
    claims.push(newClaim);
    this.setStorageItem('mock_expense_claims', claims);
    return newClaim;
  }

  async getEmployeeAdvances(_user: string): Promise<EmployeeAdvance[]> {
    return [];
  }

  async getCompanyBranding(companyName?: string): Promise<CompanyBranding> {
    return {
      companyName: companyName || 'Suntek Energy Systems Pvt. Ltd.',
      logoUrl: 'https://images.unsplash.com/photo-1599305445671-ac291c95aba9?w=200&h=200&fit=crop', // generic logo placeholder
      appIconUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=100&h=100&fit=crop', // generic app icon
      splashScreenUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1080&h=1920&fit=crop', // generic splash screen
      defaultCurrency: 'INR',
    };
  }

  async getDocTypeMeta(doctype: string): Promise<any> {
    return { name: doctype };
  }

  async getBranches(): Promise<string[]> {
    return ['Head Office', 'Hyderabad Branch', 'Bengaluru Branch', 'Chennai Branch', 'Mumbai Branch'];
  }

  async getStates(): Promise<string[]> {
    return ['Telangana', 'Andhra Pradesh', 'Karnataka', 'Maharashtra', 'Tamil Nadu', 'Delhi'];
  }
}
