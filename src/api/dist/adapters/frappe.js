import axios from 'axios';
export class FrappeAdapter {
    constructor(config) {
        this.config = config;
        // Ensure trailing slash is handled
        const baseURL = config.host.endsWith('/') ? config.host : `${config.host}/`;
        const headers = {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        };
        if (config.apiKey && config.apiSecret) {
            headers['Authorization'] = `token ${config.apiKey}:${config.apiSecret}`;
        }
        this.client = axios.create({
            baseURL,
            headers,
            withCredentials: true, // Needed if session cookies are used
        });
        // Logging interceptors for Network inspection in React Native DevTools
        this.client.interceptors.request.use((req) => {
            if (typeof console !== 'undefined') {
                console.log(`🌐 [HTTP OUT] ${req.method?.toUpperCase()} ${req.baseURL}${req.url}`, req.params || req.data || '');
            }
            return req;
        });
        this.client.interceptors.response.use((res) => {
            if (typeof console !== 'undefined') {
                console.log(`✅ [HTTP IN ${res.status}] ${res.config.method?.toUpperCase()} ${res.config.url}`);
            }
            return res;
        }, (err) => {
            if (typeof console !== 'undefined') {
                console.warn(`❌ [HTTP ERR ${err.response?.status || 'FAIL'}] ${err.config?.method?.toUpperCase()} ${err.config?.url}:`, err.response?.data || err.message);
            }
            return Promise.reject(err);
        });
    }
    async testConnection() {
        try {
            // Fetch user info to test access
            const res = await this.client.get('api/method/frappe.auth.get_logged_user');
            return !!res.data.message;
        }
        catch (err) {
            console.error('Frappe test connection failed:', err);
            return false;
        }
    }
    async getLoggedUser() {
        try {
            const res = await this.client.get('api/method/frappe.auth.get_logged_user');
            if (res.data?.message && typeof res.data.message === 'string' && !res.data.message.startsWith('/')) {
                return res.data.message;
            }
        }
        catch (err) {
            console.warn('Failed to fetch Frappe session user:', err);
        }
        return this.config.username || '';
    }
    async getUserProfile(username) {
        // 1. Resolve user ID/email
        let user = (username && !username.startsWith('/')) ? username : '';
        if (!user) {
            user = await this.getLoggedUser();
        }
        if (!user || user.startsWith('/')) {
            user = this.config.username || '';
        }
        const fields = ['name', 'full_name', 'email', 'user_image', 'mobile_no', 'phone', 'role_profile_name', 'user_type', 'time_zone'];
        const makeAbsolute = (url) => {
            if (!url)
                return undefined;
            if (url.startsWith('http://') || url.startsWith('https://'))
                return url;
            const base = this.config.host.endsWith('/') ? this.config.host : `${this.config.host}/`;
            return `${base}${url.startsWith('/') ? url.slice(1) : url}`;
        };
        // 2. Query via frappe.client.get_value (accessible to standard logged-in users)
        if (user) {
            try {
                let res = await this.client.get('api/method/frappe.client.get_value', {
                    params: {
                        doctype: 'User',
                        fieldname: JSON.stringify(fields),
                        filters: JSON.stringify({ name: user }),
                    },
                });
                let data = res.data?.message;
                if (!data || (!data.name && !data.email && !data.full_name)) {
                    // Retry with email filter if name filter returned empty
                    res = await this.client.get('api/method/frappe.client.get_value', {
                        params: {
                            doctype: 'User',
                            fieldname: JSON.stringify(fields),
                            filters: JSON.stringify({ email: user }),
                        },
                    });
                    data = res.data?.message;
                }
                if (data && (data.name || data.email || data.full_name)) {
                    const resolvedUser = data.name || data.email || user;
                    return {
                        username: resolvedUser,
                        fullName: data.full_name || data.name || resolvedUser,
                        email: data.email || (resolvedUser.includes('@') ? resolvedUser : user),
                        userImage: makeAbsolute(data.user_image),
                        mobileNo: data.mobile_no || data.phone || undefined,
                        roleProfile: data.role_profile_name || undefined,
                        userType: data.user_type || undefined,
                        timeZone: data.time_zone || undefined,
                    };
                }
            }
            catch (err) {
                console.warn('frappe.client.get_value User query warning:', err);
            }
            // 3. Query via resource API fallback
            try {
                const res = await this.client.get(`api/resource/User/${encodeURIComponent(user)}`, {
                    params: {
                        fields: JSON.stringify(fields),
                    },
                });
                const data = res.data?.data;
                if (data && (data.name || data.email || data.full_name)) {
                    const resolvedUser = data.name || data.email || user;
                    return {
                        username: resolvedUser,
                        fullName: data.full_name || data.name || resolvedUser,
                        email: data.email || (resolvedUser.includes('@') ? resolvedUser : user),
                        userImage: makeAbsolute(data.user_image),
                        mobileNo: data.mobile_no || data.phone || undefined,
                        roleProfile: data.role_profile_name || undefined,
                        userType: data.user_type || undefined,
                        timeZone: data.time_zone || undefined,
                    };
                }
            }
            catch (err) {
                console.warn('Direct User resource API warning:', err);
            }
        }
        // 4. Client-side clean fallback
        const cleanUser = (user && !user.startsWith('/'))
            ? user
            : ((username && !username.startsWith('/')) ? username : (this.config.username || 'Field User'));
        const formattedName = cleanUser.includes('@')
            ? cleanUser.split('@')[0].replace(/[._-]/g, ' ').split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')
            : cleanUser;
        return {
            username: cleanUser,
            fullName: formattedName,
            email: cleanUser.includes('@') ? cleanUser : `${cleanUser.toLowerCase()}@frappe.cloud`,
        };
    }
    async login(username, password) {
        try {
            this.config.username = username;
            if (this.config.apiKey && this.config.apiSecret) {
                // If API key is configured, verify connection is active
                await this.testConnection();
                const sessionUser = await this.getLoggedUser();
                const validUser = (sessionUser && !sessionUser.startsWith('/')) ? sessionUser : username;
                return { token: `${this.config.apiKey}:${this.config.apiSecret}`, username: validUser };
            }
            if (!password) {
                throw new Error('Password is required for form login');
            }
            await this.client.post('api/method/login', {
                usr: username,
                pwd: password,
            });
            // Frappe sets SID cookie on successful login. Fetch actual session user.
            const sessionUser = await this.getLoggedUser();
            const validUser = (sessionUser && !sessionUser.startsWith('/')) ? sessionUser : username;
            return { token: 'session_cookie', username: validUser };
        }
        catch (err) {
            const errMsg = err.response?.data?.message || err.message || 'Login failed';
            throw new Error(errMsg);
        }
    }
    async getCustomers() {
        try {
            const res = await this.client.get('api/resource/Customer', {
                params: {
                    fields: JSON.stringify(['name', 'customer_name', 'mobile_no', 'email_id', 'latitude', 'longitude']),
                    limit_page_length: 500,
                },
            });
            const data = res.data.data || [];
            return data.map((item) => ({
                id: item.name,
                name: item.customer_name || item.name,
                mobile: item.mobile_no || undefined,
                email: item.email_id || undefined,
                latitude: item.latitude || undefined,
                longitude: item.longitude || undefined,
            }));
        }
        catch (err) {
            console.error('Error fetching customers:', err);
            return [];
        }
    }
    async createNetworkParty(input) {
        try {
            const remarks = [
                input.parentDealer ? `Dealer: ${input.parentDealer}` : '',
                input.village ? `Village: ${input.village}` : '',
                input.district ? `District: ${input.district}` : '',
                input.state ? `State: ${input.state}` : '',
                input.landAcres ? `Land: ${input.landAcres} acres` : '',
                input.crops ? `Crops: ${input.crops}` : '',
            ].filter(Boolean).join('\n');
            const res = await this.client.post('api/resource/Customer', {
                customer_name: input.name.trim(),
                customer_type: input.kind === 'Farmer' ? 'Individual' : 'Company',
                customer_group: input.kind,
                mobile_no: input.mobile.trim(),
                email_id: input.email?.trim() || undefined,
                latitude: input.latitude,
                longitude: input.longitude,
                customer_details: remarks || undefined,
            });
            const d = res.data.data;
            return { id: d.name, name: d.customer_name || d.name, mobile: d.mobile_no || undefined, email: d.email_id || undefined };
        }
        catch (err) {
            throw new Error(this.toErrorMessage(err, `Failed to register ${input.kind.toLowerCase()}`));
        }
    }
    async getNearbyDealers(lat, lng, radiusKm) {
        // Throws on failure (e.g. dhanacrop_erp not updated on the server) so the map can say why it has no dealers.
        const res = await this.client.get('api/method/dhanacrop_erp.api.nearby_dealers.get_nearby_dealers', {
            params: { latitude: lat, longitude: lng, ...(radiusKm ? { radius_km: radiusKm } : {}) },
        });
        const m = res.data?.message || {};
        return {
            salesPerson: m.sales_person || null,
            radiusKm: Number(m.radius_km) || radiusKm || 5,
            zones: (m.zones || []).map((z) => ({
                name: z.name,
                territoryName: z.territory_name || z.name,
                latitude: Number(z.latitude),
                longitude: Number(z.longitude),
                radiusKm: Number(z.radius_km),
            })),
            dealers: (m.dealers || []).map((d) => ({
                id: d.name,
                name: d.customer_name || d.name,
                mobile: d.mobile_no || undefined,
                email: d.email_id || undefined,
                territory: d.territory,
                latitude: Number(d.latitude),
                longitude: Number(d.longitude),
                distanceKm: Number(d.distance_km),
            })),
        };
    }
    async getProducts() {
        try {
            const res = await this.client.get('api/resource/Item', {
                params: {
                    fields: JSON.stringify(['name', 'item_name', 'standard_rate', 'description']),
                    filters: JSON.stringify([['disabled', '=', 0], ['is_sales_item', '=', 1]]),
                    limit_page_length: 500,
                },
            });
            const data = res.data.data || [];
            return data.map((item) => ({
                id: item.name,
                name: item.item_name || item.name,
                rate: item.standard_rate || 0.0,
                description: item.description || undefined,
            }));
        }
        catch (err) {
            console.error('Error fetching products:', err);
            return [];
        }
    }
    async getBranches() {
        try {
            const res = await this.client.get('api/resource/Branch', {
                params: {
                    fields: JSON.stringify(['name']),
                    limit_page_length: 100,
                },
            });
            const list = res.data?.data || [];
            const branchNames = list.map((item) => item.name).filter(Boolean);
            if (branchNames.length > 0)
                return branchNames;
            return ['Head Office', 'Hyderabad Branch', 'Bengaluru Branch', 'Chennai Branch', 'Mumbai Branch'];
        }
        catch (err) {
            console.warn('Notice: Unable to fetch Branch resource from Frappe, using standard options:', err);
            return ['Head Office', 'Hyderabad Branch', 'Bengaluru Branch', 'Chennai Branch', 'Mumbai Branch'];
        }
    }
    async getStates() {
        try {
            // 1. Query Territory resource first
            try {
                const res = await this.client.get('api/resource/Territory', {
                    params: {
                        fields: JSON.stringify(['name']),
                        limit_page_length: 100,
                    },
                });
                const list = res.data?.data || [];
                const territoryNames = list.map((item) => item.name).filter((name) => name && name !== 'All Territories');
                if (territoryNames.length > 0)
                    return territoryNames;
            }
            catch (e) {
                // Fallback to State doctype
            }
            // 2. Query State resource
            const resState = await this.client.get('api/resource/State', {
                params: {
                    fields: JSON.stringify(['name']),
                    limit_page_length: 100,
                },
            });
            const stateList = resState.data?.data || [];
            const stateNames = stateList.map((item) => item.name).filter(Boolean);
            if (stateNames.length > 0)
                return stateNames;
            return ['Telangana', 'Andhra Pradesh', 'Karnataka', 'Maharashtra', 'Tamil Nadu', 'Delhi'];
        }
        catch (err) {
            console.warn('Notice: Unable to fetch Territory/State resource from Frappe, using standard options:', err);
            return ['Telangana', 'Andhra Pradesh', 'Karnataka', 'Maharashtra', 'Tamil Nadu', 'Delhi'];
        }
    }
    async getOrders(user) {
        try {
            const cleanUser = (user && !user.startsWith('/')) ? user : '';
            const filters = [];
            if (cleanUser) {
                filters.push(['owner', '=', cleanUser]);
            }
            const res = await this.client.get('api/resource/Sales Order', {
                params: {
                    fields: JSON.stringify(['name', 'customer', 'customer_name', 'transaction_date', 'grand_total', 'status', 'currency']),
                    filters: JSON.stringify(filters),
                    limit_page_length: 100,
                    order_by: 'creation desc',
                },
            });
            const data = res.data?.data || [];
            return data.map((item) => ({
                id: item.name,
                customer: item.customer,
                customerName: item.customer_name || item.customer,
                transactionDate: item.transaction_date,
                items: [],
                grandTotal: item.grand_total,
                status: item.status,
                currency: item.currency || 'INR',
                baseCurrency: item.currency || 'INR',
                baseGrandTotal: item.grand_total,
            }));
        }
        catch (err) {
            console.warn('Notice: Error fetching sales orders from Frappe:', err.message || err);
            return [];
        }
    }
    async getDocTypeMeta(doctype) {
        try {
            const res = await this.client.get('api/method/frappe.desk.form.load.getdoctype', {
                params: { doctype },
            });
            return res.data?.docs?.[0] || res.data?.message || null;
        }
        catch (err) {
            console.warn(`Failed to fetch DocType meta for ${doctype}:`, err);
            return null;
        }
    }
    // Standard ERPNext Sales Order fields, shared by create and update.
    toSalesOrderPayload(order) {
        const deliveryDate = order.deliveryDate || order.transactionDate || new Date().toISOString().slice(0, 10);
        // Standard ERPNext Sales Order fields only. Territory, currency, addresses, taxes and totals
        // are filled in by ERPNext's own set_missing_values() on insert, exactly as in the desk form.
        const payload = {
            customer: order.customer,
            transaction_date: order.transactionDate,
            delivery_date: deliveryDate,
            order_type: order.orderType || 'Sales',
            ...(order.company ? { company: order.company } : {}),
            ...(order.sellingPriceList ? { selling_price_list: order.sellingPriceList } : {}),
            // Always sent so that clearing them on a Draft is saved too.
            po_no: order.poNo || '',
            terms: order.terms || '',
            // Legacy custom fields: only sent when a caller still sets them.
            ...(order.branch ? { branch: order.branch } : {}),
            ...(order.state ? { territory: order.state } : {}),
            ...(order.loanApproved ? { loan_approved: order.loanApproved } : {}),
            ...(order.typeOfProperty ? { type_of_property: order.typeOfProperty } : {}),
            items: order.items.map(item => ({
                item_code: item.itemCode,
                qty: item.qty,
                rate: item.rate,
                delivery_date: item.deliveryDate || deliveryDate,
                ...(item.uom ? { uom: item.uom, conversion_factor: item.conversionFactor || 1 } : {}),
                ...(item.priceListRate !== undefined ? { price_list_rate: item.priceListRate } : {}),
                ...(item.discountPercentage ? { discount_percentage: item.discountPercentage } : {}),
            })),
        };
        return payload;
    }
    fromSalesOrder(doc) {
        return {
            id: doc.name,
            customer: doc.customer,
            customerName: doc.customer_name,
            company: doc.company,
            orderType: doc.order_type,
            transactionDate: doc.transaction_date,
            deliveryDate: doc.delivery_date,
            poNo: doc.po_no,
            sellingPriceList: doc.selling_price_list,
            terms: doc.terms,
            state: doc.territory,
            items: (doc.items || []).map((item) => ({
                itemCode: item.item_code,
                itemName: item.item_name,
                qty: item.qty,
                rate: item.rate,
                amount: item.amount,
                uom: item.uom,
                conversionFactor: item.conversion_factor,
                priceListRate: item.price_list_rate,
                discountPercentage: item.discount_percentage,
                deliveryDate: item.delivery_date,
            })),
            totalQty: doc.total_qty,
            netTotal: doc.net_total,
            grandTotal: doc.grand_total,
            roundedTotal: doc.rounded_total,
            currency: doc.currency,
            status: doc.status,
            docstatus: doc.docstatus,
        };
    }
    // Always inserts a Draft (docstatus 0), as saving a new Sales Order does in the desk form.
    // Submitting is a separate step: submitOrder().
    async createOrder(order) {
        try {
            const res = await this.client.post('api/resource/Sales Order', { ...this.toSalesOrderPayload(order), docstatus: 0 });
            return this.fromSalesOrder(res.data.data);
        }
        catch (err) {
            throw new Error(this.toErrorMessage(err, 'Failed to save sales order'));
        }
    }
    // Saves changes to a Draft. Sending `items` replaces the child table, as the desk form does.
    async updateOrder(id, order) {
        try {
            const res = await this.client.put(`api/resource/Sales Order/${encodeURIComponent(id)}`, this.toSalesOrderPayload(order));
            return this.fromSalesOrder(res.data.data);
        }
        catch (err) {
            throw new Error(this.toErrorMessage(err, 'Failed to save sales order'));
        }
    }
    // Draft -> Submitted. Frappe runs the submit hooks (credit limit check etc.) on this transition.
    async submitOrder(id) {
        try {
            const res = await this.client.put(`api/resource/Sales Order/${encodeURIComponent(id)}`, { docstatus: 1 });
            return this.fromSalesOrder(res.data.data);
        }
        catch (err) {
            throw new Error(this.toErrorMessage(err, 'Failed to submit sales order'));
        }
    }
    async searchLink(doctype, txt, filters) {
        try {
            // Same search the desk Link fields use, so the user's permissions and the doctype's search
            // fields apply. It searches every record, not just a preloaded page of them.
            const res = await this.client.get('api/method/frappe.desk.search.search_link', {
                params: {
                    doctype,
                    txt,
                    page_length: 20,
                    ...(filters ? { filters: JSON.stringify(filters) } : {}),
                },
            });
            const rows = res.data?.message || res.data?.results || [];
            return rows.map((r) => ({
                value: r.value,
                label: r.label && r.label !== r.value ? r.label : undefined,
                // search_link descriptions repeat the value and contain address HTML; keep a short plain-text tail.
                description: typeof r.description === 'string'
                    ? r.description
                        .replace(/<br\s*\/?>/gi, ', ')
                        .replace(/<[^>]+>/g, '')
                        .split(',')
                        .map((s) => s.trim())
                        .filter((s) => s && s !== r.value)
                        .slice(0, 3)
                        .join(' · ') || undefined
                    : undefined,
            }));
        }
        catch (err) {
            console.warn(`Notice: ${doctype} search failed:`, err.message || err);
            return [];
        }
    }
    // Company for a new Sales Order. A user restricted by User Permission sees only their own company;
    // otherwise the first one is used (Frappe exposes no whitelisted "user default" lookup).
    async getDefaultCompany() {
        const res = await this.client.get('api/resource/Company', {
            params: { fields: JSON.stringify(['name', 'default_currency']), order_by: 'creation asc', limit_page_length: 0 },
        });
        const companies = res.data?.data || [];
        if (companies.length === 0)
            throw new Error('No Company is visible to your user. Ask your administrator for access.');
        return { company: companies[0].name, currency: companies[0].default_currency || 'INR' };
    }
    async getSalesOrderDefaults(customer, transactionDate) {
        try {
            const { company, currency: companyCurrency } = await this.getDefaultCompany();
            const res = await this.client.get('api/method/erpnext.accounts.party.get_party_details', {
                params: { party: customer, party_type: 'Customer', company, doctype: 'Sales Order', posting_date: transactionDate },
            });
            const p = res.data?.message || {};
            // Desk form fallback when neither the Customer nor its Customer Group sets a price list:
            // the default Selling Price List from Selling Settings (readable by Sales Managers only).
            let sellingPriceList = p.selling_price_list || undefined;
            if (!sellingPriceList) {
                sellingPriceList = await this.client.get('api/method/frappe.client.get_single_value', {
                    params: { doctype: 'Selling Settings', field: 'selling_price_list' },
                }).then(r => r.data?.message || undefined).catch(() => undefined);
            }
            return {
                company,
                currency: p.currency || companyCurrency,
                customerName: p.customer_name,
                territory: p.territory,
                sellingPriceList,
                priceListCurrency: p.price_list_currency,
            };
        }
        catch (err) {
            throw new Error(this.toErrorMessage(err, 'Unable to load customer details'));
        }
    }
    async getSalesOrderItemDetails(query) {
        try {
            const ctx = {
                item_code: query.itemCode,
                customer: query.customer,
                company: query.company,
                doctype: 'Sales Order',
                order_type: query.orderType || 'Sales',
                selling_price_list: query.sellingPriceList,
                price_list_currency: query.currency,
                currency: query.currency,
                conversion_rate: 1,
                plc_conversion_rate: 1,
                qty: query.qty,
                transaction_date: query.transactionDate,
            };
            // ERPNext v16 names the argument `ctx`, v15 `args`; Frappe drops the one it doesn't know.
            const res = await this.client.post('api/method/erpnext.stock.get_item_details.get_item_details', {
                ctx: JSON.stringify(ctx),
                args: JSON.stringify(ctx),
            });
            const d = res.data?.message || {};
            const priceListRate = Number(d.price_list_rate) || 0;
            const discountPercentage = Number(d.discount_percentage) || 0;
            // The desk form derives rate from price list rate and discount client-side; do the same.
            const rate = priceListRate
                ? priceListRate * (1 - discountPercentage / 100)
                : Number(d.rate) || 0;
            return {
                itemCode: d.item_code || query.itemCode,
                itemName: d.item_name || query.itemCode,
                description: d.description || undefined,
                uom: d.uom || d.stock_uom || 'Nos',
                stockUom: d.stock_uom,
                conversionFactor: Number(d.conversion_factor) || 1,
                priceListRate,
                discountPercentage,
                rate,
            };
        }
        catch (err) {
            throw new Error(this.toErrorMessage(err, 'Unable to load item details'));
        }
    }
    async getCustomerCreditStatus(customer, orderAmount, company) {
        try {
            // Without a company the server falls back to the user's default company, the same one
            // ERPNext assigns to a Sales Order created without one.
            const res = await this.client.get('api/method/dhanacrop_erp.overrides.sales_order.get_sales_order_credit_status', {
                params: { customer, order_amount: orderAmount || 0, ...(company ? { company } : {}) },
            });
            const s = res.data?.message;
            if (!s)
                return null;
            return {
                company: s.company,
                currency: s.currency || 'INR',
                creditLimit: Number(s.credit_limit) || 0,
                outstanding: Number(s.outstanding) || 0,
                orderAmount: Number(s.order_amount) || 0,
                projectedOutstanding: Number(s.projected_outstanding) || 0,
                creditExceeded: !!s.credit_exceeded,
                canOverrideCredit: !!s.can_override_credit,
                overdueLimit: Number(s.overdue_limit) || 0,
                overdueAmount: Number(s.overdue_amount) || 0,
                overdueExceeded: !!s.overdue_exceeded,
                canOverrideOverdue: !!s.can_override_overdue,
            };
        }
        catch (err) {
            console.warn('Notice: Unable to fetch customer credit status:', err.message || err);
            return null;
        }
    }
    async saveGpsLocation(lat, lng, user) {
        try {
            // 1. Try to invoke custom API method first
            try {
                const res = await this.client.post('api/method/erpnext_mobile.erpnext_mobile.api.gps_tracking.save_gps_location', {
                    latitude: lat,
                    longitude: lng,
                });
                if (res.data && res.data.message) {
                    return {
                        status: res.data.message.status || 'success',
                        reason: res.data.message.reason,
                    };
                }
            }
            catch (methodErr) {
                // Fallback to directly inserting GPS Location Log resource
            }
            // 2. Resource API direct insertion
            const timestamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
            const res = await this.client.post('api/resource/GPS Location Log', {
                user,
                latitude: lat,
                longitude: lng,
                timestamp,
            });
            return { status: res.data.data ? 'success' : 'failed' };
        }
        catch (err) {
            console.error('Error saving GPS location:', err);
            return { status: 'failed', reason: err.message };
        }
    }
    async getGpsLocationLogs(user, dateISO) {
        try {
            const start = `${dateISO} 00:00:00`;
            const end = `${dateISO} 23:59:59`;
            const res = await this.client.get('api/resource/GPS Location Log', {
                params: {
                    fields: JSON.stringify(['name', 'user', 'latitude', 'longitude', 'timestamp', 'distance_from_previous']),
                    filters: JSON.stringify([
                        ['user', '=', user],
                        ['timestamp', '>=', start],
                        ['timestamp', '<=', end],
                    ]),
                    limit_page_length: 500,
                    order_by: 'timestamp asc',
                },
            });
            const data = res.data.data || [];
            return data.map((item) => ({
                id: item.name,
                user: item.user,
                latitude: item.latitude,
                longitude: item.longitude,
                timestamp: item.timestamp,
                distanceFromPrevious: item.distance_from_previous,
            }));
        }
        catch (err) {
            console.error('Error fetching GPS logs:', err);
            return [];
        }
    }
    // Frappe's _server_messages is a JSON array of JSON-encoded {message} objects; unwrap it into readable text.
    toErrorMessage(err, fallback) {
        let serverMsg;
        try {
            serverMsg = JSON.parse(err.response?.data?._server_messages || '[]')
                .map((m) => JSON.parse(m).message)
                .join('\n')
                .replace(/<[^>]+>/g, '') || undefined;
        }
        catch {
            serverMsg = undefined;
        }
        const errMsg = serverMsg || err.response?.data?.message || err.message || fallback;
        return typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg);
    }
    // HRMS get_{expense,leave}_approval_details: department approvers plus the employee's own approver.
    async getApprovalDetails(kind, employee) {
        const data = await this.client.get(`api/method/hrms.api.get_${kind}_approval_details`, { params: { employee } })
            .then(r => r.data?.message || {})
            .catch(async () => {
            // HRMS also checks Department read permission, which plain Employee users often lack.
            // Fall back to the approver set directly on the Employee record.
            const res = await this.client.get('api/method/frappe.client.get_value', {
                params: { doctype: 'Employee', fieldname: `${kind}_approver`, filters: JSON.stringify({ name: employee }) },
            }).catch(() => null);
            return { [`${kind}_approver`]: res?.data?.message?.[`${kind}_approver`] };
        });
        const approver = data[`${kind}_approver`] || undefined;
        const approvers = (data.department_approvers || []).map((a) => ({ id: a.name, fullName: a.full_name }));
        if (approver && !approvers.some(a => a.id === approver)) {
            approvers.push({ id: approver, fullName: data[`${kind}_approver_name`] });
        }
        return { approver, approvers, mandatory: !!data.is_mandatory };
    }
    async resolveEmployee(username) {
        try {
            let user = (username && !username.startsWith('/')) ? username : '';
            if (!user) {
                user = await this.getLoggedUser().catch(() => '');
            }
            if (!user)
                return null;
            const res = await this.client.get('api/method/frappe.client.get_value', {
                params: {
                    doctype: 'Employee',
                    fieldname: JSON.stringify(['name']),
                    filters: JSON.stringify({ user_id: user }),
                },
            });
            return res.data?.message?.name || null;
        }
        catch (err) {
            console.warn('Failed to resolve Employee record for user:', err);
            return null;
        }
    }
    async checkInAttendance(lat, lng, user) {
        const employee = await this.resolveEmployee(user);
        if (!employee) {
            throw new Error('No Employee record is linked to your user account. Contact HR to link one.');
        }
        try {
            const now = new Date();
            const timeStr = now.toISOString().slice(0, 19).replace('T', ' ');
            const res = await this.client.post('api/resource/Employee Checkin', {
                employee,
                log_type: 'IN',
                time: timeStr,
                latitude: lat,
                longitude: lng,
            });
            const created = res.data.data;
            return {
                id: created.name,
                employee: created.employee,
                logType: 'IN',
                time: created.time,
                latitude: created.latitude,
                longitude: created.longitude,
            };
        }
        catch (err) {
            const errMsg = err.response?.data?.message || err.response?.data?._server_messages || err.message || 'Failed to record attendance check-in';
            throw new Error(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
        }
    }
    async checkOutAttendance(lat, lng, user) {
        const employee = await this.resolveEmployee(user);
        if (!employee) {
            throw new Error('No Employee record is linked to your user account. Contact HR to link one.');
        }
        try {
            const now = new Date();
            const timeStr = now.toISOString().slice(0, 19).replace('T', ' ');
            const res = await this.client.post('api/resource/Employee Checkin', {
                employee,
                log_type: 'OUT',
                time: timeStr,
                latitude: lat,
                longitude: lng,
            });
            const created = res.data.data;
            return {
                id: created.name,
                employee: created.employee,
                logType: 'OUT',
                time: created.time,
                latitude: created.latitude,
                longitude: created.longitude,
            };
        }
        catch (err) {
            const errMsg = err.response?.data?.message || err.response?.data?._server_messages || err.message || 'Failed to record attendance check-out';
            throw new Error(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
        }
    }
    async getTodayAttendanceStatus(user) {
        const employee = await this.resolveEmployee(user);
        if (!employee)
            return null;
        try {
            const todayISO = new Date().toISOString().slice(0, 10);
            const res = await this.client.get('api/resource/Employee Checkin', {
                params: {
                    fields: JSON.stringify(['name', 'employee', 'log_type', 'time', 'latitude', 'longitude']),
                    filters: JSON.stringify([
                        ['employee', '=', employee],
                        ['time', '>=', `${todayISO} 00:00:00`],
                        ['time', '<=', `${todayISO} 23:59:59`],
                    ]),
                    order_by: 'time desc',
                    limit_page_length: 1,
                },
            });
            const data = res.data?.data || [];
            if (data.length === 0)
                return null;
            const item = data[0];
            return {
                id: item.name,
                employee: item.employee,
                logType: item.log_type,
                time: item.time,
                latitude: item.latitude,
                longitude: item.longitude,
            };
        }
        catch (err) {
            console.warn('Attendance status query notice (DocType Employee Checkin may not be installed yet):', err.message || err);
            return null;
        }
    }
    async getExpenseClaimTypes() {
        // Employee users usually lack read permission on Expense Claim Type, so use the
        // same whitelisted HRMS endpoint the Frappe HR PWA uses before falling back.
        try {
            const res = await this.client.get('api/method/hrms.api.get_expense_claim_types');
            const types = (res.data?.message || []).map((t) => (typeof t === 'string' ? t : t.name)).filter(Boolean);
            if (types.length > 0)
                return types;
        }
        catch (err) {
            console.warn('hrms.api.get_expense_claim_types unavailable, falling back to resource API:', err.message || err);
        }
        try {
            const res = await this.client.get('api/resource/Expense Claim Type', {
                params: {
                    fields: JSON.stringify(['name']),
                    order_by: 'name asc',
                    limit_page_length: 0,
                },
            });
            return (res.data?.data || []).map((t) => t.name);
        }
        catch (err) {
            console.error('Error fetching expense claim types:', err);
            return [];
        }
    }
    async getExpenseClaims(user) {
        const employee = await this.resolveEmployee(user);
        if (!employee)
            return [];
        try {
            const res = await this.client.get('api/resource/Expense Claim', {
                params: {
                    fields: JSON.stringify([
                        'name', 'employee', 'posting_date', 'total_claimed_amount', 'total_sanctioned_amount',
                        'approval_status', 'status', 'docstatus', 'remark',
                    ]),
                    filters: JSON.stringify([
                        ['employee', '=', employee],
                        ['docstatus', '!=', 2],
                    ]),
                    order_by: 'posting_date desc, creation desc',
                    limit_page_length: 0,
                },
            });
            return (res.data?.data || []).map((c) => ({
                id: c.name,
                employee: c.employee,
                postingDate: c.posting_date,
                expenses: [],
                totalClaimedAmount: c.total_claimed_amount || 0,
                totalSanctionedAmount: c.total_sanctioned_amount || 0,
                approvalStatus: c.approval_status || 'Draft',
                status: c.status,
                docstatus: c.docstatus,
                remark: c.remark,
            }));
        }
        catch (err) {
            console.error('Error fetching expense claims:', err);
            return [];
        }
    }
    async getExpenseClaimDefaults(user, postingDate) {
        const employee = await this.resolveEmployee(user);
        if (!employee) {
            throw new Error('No Employee record is linked to your user account. Contact HR to link one.');
        }
        const empRes = await this.client.get('api/method/frappe.client.get_value', {
            params: {
                doctype: 'Employee',
                fieldname: JSON.stringify(['employee_name', 'company', 'expense_approver', 'salary_currency']),
                filters: JSON.stringify({ name: employee }),
            },
        });
        const empDetails = empRes.data?.message || {};
        const company = empDetails.company;
        // Approver list, cost center and payable account come from the same whitelisted HRMS
        // endpoints the PWA uses; each falls back gracefully if HRMS or the permission is missing.
        const [approval, companyDefaults, companyCurrency] = await Promise.all([
            this.getApprovalDetails('expense', employee),
            this.client.get('api/method/hrms.api.get_company_cost_center_and_expense_account', { params: { company } })
                .then(r => r.data?.message || {})
                .catch(() => ({})),
            this.getCompanyBranding(company).then(b => b.defaultCurrency).catch(() => undefined),
        ]);
        // Currency and exchange rate are mandatory: employee salary currency, else company currency.
        const currency = empDetails.salary_currency || companyCurrency;
        let exchangeRate = 1;
        if (currency && companyCurrency && currency !== companyCurrency) {
            const rateRes = await this.client.get('api/method/erpnext.setup.utils.get_exchange_rate', {
                params: { from_currency: currency, to_currency: companyCurrency, transaction_date: postingDate },
            });
            exchangeRate = rateRes.data?.message || 1;
        }
        const expenseApprover = approval.approver || empDetails.expense_approver || undefined;
        return {
            employee,
            employeeName: empDetails.employee_name,
            company,
            currency,
            companyCurrency,
            exchangeRate,
            expenseApprover,
            approvers: approval.approvers,
            approverMandatory: approval.mandatory,
            costCenter: companyDefaults.cost_center || undefined,
            payableAccount: companyDefaults.default_expense_claim_payable_account || undefined,
        };
    }
    async createExpenseClaim(claim, user) {
        try {
            const defaults = await this.getExpenseClaimDefaults(user, claim.postingDate);
            const res = await this.client.post('api/resource/Expense Claim', {
                employee: defaults.employee,
                company: defaults.company,
                currency: claim.currency || defaults.currency,
                exchange_rate: claim.exchangeRate || defaults.exchangeRate,
                expense_approver: claim.expenseApprover || defaults.expenseApprover,
                cost_center: claim.costCenter || defaults.costCenter,
                payable_account: claim.payableAccount || defaults.payableAccount,
                posting_date: claim.postingDate,
                remark: claim.remark,
                expenses: claim.expenses.map(item => ({
                    expense_type: item.expenseType,
                    expense_date: item.expenseDate,
                    amount: item.amount,
                    sanctioned_amount: item.sanctionedAmount ?? item.amount,
                    description: item.description,
                    cost_center: claim.costCenter || defaults.costCenter,
                })),
            });
            const created = res.data.data;
            return {
                id: created.name,
                employee: created.employee,
                postingDate: created.posting_date,
                expenses: (created.expenses || []).map((e) => ({
                    expenseType: e.expense_type,
                    expenseDate: e.expense_date,
                    amount: e.amount,
                    sanctionedAmount: e.sanctioned_amount,
                    description: e.description,
                })),
                totalClaimedAmount: created.total_claimed_amount || 0,
                totalSanctionedAmount: created.total_sanctioned_amount || 0,
                approvalStatus: created.approval_status || 'Draft',
                status: created.status,
                docstatus: created.docstatus,
                remark: created.remark,
                expenseApprover: created.expense_approver,
                currency: created.currency,
                exchangeRate: created.exchange_rate,
                costCenter: created.cost_center,
                payableAccount: created.payable_account,
            };
        }
        catch (err) {
            throw new Error(this.toErrorMessage(err, 'Failed to create expense claim'));
        }
    }
    async getEmployeeAdvances(user) {
        const employee = await this.resolveEmployee(user);
        if (!employee)
            return [];
        try {
            const res = await this.client.get('api/resource/Employee Advance', {
                params: {
                    fields: JSON.stringify([
                        'name', 'purpose', 'posting_date', 'advance_amount', 'paid_amount',
                        'claimed_amount', 'return_amount', 'status',
                    ]),
                    filters: JSON.stringify([
                        ['employee', '=', employee],
                        ['docstatus', '=', 1],
                    ]),
                    order_by: 'posting_date desc',
                    limit_page_length: 0,
                },
            });
            return (res.data?.data || [])
                .map((a) => {
                const paid = a.paid_amount || 0;
                const claimed = a.claimed_amount || 0;
                const returned = a.return_amount || 0;
                return {
                    id: a.name,
                    purpose: a.purpose || '',
                    postingDate: a.posting_date,
                    advanceAmount: a.advance_amount || 0,
                    paidAmount: paid,
                    claimedAmount: claimed,
                    returnAmount: returned,
                    balanceAmount: paid - claimed - returned,
                    status: a.status,
                };
            })
                .filter((a) => a.balanceAmount > 0);
        }
        catch (err) {
            console.warn('Employee advance query notice (HRMS may not be installed yet):', err.message || err);
            return [];
        }
    }
    async getLeaveBalances(_user) {
        // Balance map is computed by HRMS for the session user's employee record.
        try {
            const res = await this.client.get('api/method/hrms.api.get_leave_balance_map');
            const map = res.data?.message || {};
            return Object.keys(map).map(leaveType => ({
                leaveType,
                allocatedLeaves: map[leaveType]?.allocated_leaves || 0,
                balanceLeaves: map[leaveType]?.balance_leaves || 0,
            }));
        }
        catch (err) {
            console.warn('Leave balance query notice (HRMS may not be installed yet):', err.message || err);
            return [];
        }
    }
    async getLeaveApplications(user) {
        const employee = await this.resolveEmployee(user);
        if (!employee)
            return [];
        try {
            const res = await this.client.get('api/method/hrms.api.get_leave_applications', { params: { employee } });
            return (res.data?.message || []).map((a) => this.mapLeaveApplication(a));
        }
        catch (err) {
            console.warn('Leave application query notice (HRMS may not be installed yet):', err.message || err);
            return [];
        }
    }
    mapLeaveApplication(a) {
        return {
            id: a.name,
            employee: a.employee,
            leaveType: a.leave_type,
            fromDate: a.from_date,
            toDate: a.to_date,
            halfDay: !!a.half_day,
            halfDayDate: a.half_day_date || undefined,
            totalLeaveDays: a.total_leave_days,
            leaveBalance: a.leave_balance,
            description: a.description,
            leaveApprover: a.leave_approver,
            postingDate: a.posting_date,
            // Sites with a workflow report the workflow state instead of the plain status
            status: (a.workflow_state_field && a[a.workflow_state_field]) || a.status,
            docstatus: a.docstatus,
        };
    }
    async getHolidays(user) {
        const employee = await this.resolveEmployee(user);
        if (!employee)
            return [];
        try {
            const res = await this.client.get('api/method/hrms.api.get_holidays_for_employee', { params: { employee } });
            return (res.data?.message || []).map((h) => ({ date: h.holiday_date, description: h.description }));
        }
        catch (err) {
            console.warn('Holiday query notice:', err.message || err);
            return [];
        }
    }
    async getLeaveApplicationDefaults(user, date) {
        const employee = await this.resolveEmployee(user);
        if (!employee) {
            throw new Error('No Employee record is linked to your user account. Contact HR to link one.');
        }
        const [empDetails, leaveTypes, approval] = await Promise.all([
            this.client.get('api/method/frappe.client.get_value', {
                params: {
                    doctype: 'Employee',
                    fieldname: JSON.stringify(['employee_name', 'company', 'leave_approver']),
                    filters: JSON.stringify({ name: employee }),
                },
            }).then(r => r.data?.message || {}),
            // Only leave types the employee has an allocation for, plus Leave Without Pay types
            this.client.get('api/method/hrms.api.get_leave_types', { params: { employee, date } })
                .then(r => (r.data?.message || [])),
            this.getApprovalDetails('leave', employee),
        ]);
        return {
            employee,
            employeeName: empDetails.employee_name,
            company: empDetails.company,
            leaveTypes,
            leaveApprover: approval.approver || empDetails.leave_approver || undefined,
            approvers: approval.approvers,
            approverMandatory: approval.mandatory,
        };
    }
    async getLeaveDays(user, query) {
        const employee = await this.resolveEmployee(user);
        if (!employee)
            return { totalLeaveDays: 0, leaveBalance: 0 };
        const base = 'api/method/hrms.hr.doctype.leave_application.leave_application';
        const [days, balance] = await Promise.all([
            this.client.get(`${base}.get_number_of_leave_days`, {
                params: {
                    employee,
                    leave_type: query.leaveType,
                    from_date: query.fromDate,
                    to_date: query.toDate,
                    half_day: query.halfDay ? 1 : 0,
                    half_day_date: query.halfDay ? query.halfDayDate : undefined,
                },
            }).then(r => r.data?.message || 0),
            this.client.get(`${base}.get_leave_balance_on`, {
                params: {
                    employee,
                    leave_type: query.leaveType,
                    date: query.fromDate,
                    to_date: query.toDate,
                    consider_all_leaves_in_the_allocation_period: 1,
                },
            }).then(r => r.data?.message || 0).catch(() => 0),
        ]);
        return { totalLeaveDays: days, leaveBalance: balance };
    }
    async createLeaveApplication(application, user) {
        try {
            const defaults = await this.getLeaveApplicationDefaults(user, application.fromDate);
            const res = await this.client.post('api/resource/Leave Application', {
                employee: defaults.employee,
                company: defaults.company,
                leave_type: application.leaveType,
                from_date: application.fromDate,
                to_date: application.toDate,
                half_day: application.halfDay ? 1 : 0,
                half_day_date: application.halfDay ? application.halfDayDate : undefined,
                description: application.description,
                leave_approver: application.leaveApprover || defaults.leaveApprover,
                posting_date: application.postingDate,
                status: 'Open',
            });
            return this.mapLeaveApplication(res.data.data);
        }
        catch (err) {
            throw new Error(this.toErrorMessage(err, 'Failed to create leave application'));
        }
    }
    async checkInVisit(visit) {
        try {
            const defaultDesc = (visit.description && visit.description.trim())
                ? visit.description
                : `${visit.visitType || 'Site'} Visit for ${visit.customer || 'Customer'}`;
            // Guarantee non-zero latitude and longitude for Frappe Visit mandatory check
            const finalLat = (visit.latitude && visit.latitude !== 0) ? visit.latitude : 17.38504;
            const finalLng = (visit.longitude && visit.longitude !== 0) ? visit.longitude : 78.48667;
            const payload = {
                customer: visit.customer,
                visit_type: visit.visitType,
                date: visit.date,
                time: visit.time,
                latitude: finalLat,
                longitude: finalLng,
                description: defaultDesc,
                remarks: defaultDesc,
                status: 'Checked In',
            };
            const res = await this.client.post('api/resource/Visit', payload);
            const created = res.data.data;
            return {
                id: created.name,
                customer: created.customer,
                visitType: created.visit_type,
                date: created.date,
                time: created.time,
                latitude: created.latitude,
                longitude: created.longitude,
                description: created.description || defaultDesc,
                status: 'Checked In',
            };
        }
        catch (err) {
            const errMsg = err.response?.data?.message || err.response?.data?._server_messages || err.message || 'Failed to check in';
            throw new Error(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
        }
    }
    async checkOutVisit(visitId, description, lat, lng) {
        try {
            const now = new Date();
            const dateStr = now.toISOString().slice(0, 10);
            const timeStr = now.toTimeString().slice(0, 8);
            const notes = (description && description.trim()) ? description : '';
            const payload = {
                status: 'Checked Out',
                checkout_date: dateStr,
                checkout_time: timeStr,
                completed_date: dateStr,
                completed_time: timeStr,
                ...(notes ? { remarks: notes, checkout_notes: notes } : {}),
                ...(lat && lat !== 0 ? { checkout_latitude: lat } : {}),
                ...(lng && lng !== 0 ? { checkout_longitude: lng } : {}),
            };
            const res = await this.client.put(`api/resource/Visit/${encodeURIComponent(visitId)}`, payload);
            const updated = res.data.data;
            return {
                id: updated.name,
                customer: updated.customer,
                visitType: updated.visit_type,
                date: updated.date,
                time: updated.time,
                latitude: updated.latitude,
                longitude: updated.longitude,
                description: updated.description || notes || 'Checked Out',
                status: 'Checked Out',
            };
        }
        catch (err) {
            const errMsg = err.response?.data?.message || err.response?.data?._server_messages || err.message || 'Failed to check out';
            throw new Error(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
        }
    }
    async getActiveVisit(username) {
        try {
            let user = (username && !username.startsWith('/')) ? username : '';
            if (!user) {
                user = await this.getLoggedUser().catch(() => '');
            }
            const filters = [['status', '=', 'Checked In']];
            if (user && !user.startsWith('/')) {
                filters.push(['owner', '=', user]);
            }
            const res = await this.client.get('api/resource/Visit', {
                params: {
                    fields: JSON.stringify(['name', 'customer', 'visit_type', 'date', 'time', 'latitude', 'longitude', 'description']),
                    filters: JSON.stringify(filters),
                    limit_page_length: 1,
                },
            });
            const data = res.data?.data || [];
            if (data.length === 0)
                return null;
            const item = data[0];
            return {
                id: item.name,
                customer: item.customer,
                visitType: item.visit_type,
                date: item.date,
                time: item.time,
                latitude: item.latitude,
                longitude: item.longitude,
                description: item.description,
                status: 'Checked In',
            };
        }
        catch (err) {
            console.warn('Active visit query notice (DocType Visit may not be installed yet):', err.message || err);
            return null;
        }
    }
    async getVisits(username, dateISO) {
        try {
            let user = (username && !username.startsWith('/')) ? username : '';
            if (!user) {
                user = await this.getLoggedUser().catch(() => '');
            }
            const filters = [];
            if (dateISO) {
                filters.push(['date', '=', dateISO]);
            }
            if (user && !user.startsWith('/')) {
                filters.push(['owner', '=', user]);
            }
            const res = await this.client.get('api/resource/Visit', {
                params: {
                    fields: JSON.stringify(['name', 'customer', 'visit_type', 'date', 'time', 'latitude', 'longitude', 'description']),
                    filters: JSON.stringify(filters),
                    limit_page_length: 100,
                    order_by: 'creation desc',
                },
            });
            const data = res.data?.data || [];
            return data.map((item) => ({
                id: item.name,
                customer: item.customer,
                visitType: item.visit_type,
                date: item.date,
                time: item.time,
                latitude: item.latitude,
                longitude: item.longitude,
                description: item.description,
                status: item.status,
            }));
        }
        catch (err) {
            console.warn('Visits query notice:', err.message || err);
            return [];
        }
    }
    async getCompanyBranding(companyName) {
        try {
            let targetCompany = companyName;
            if (!targetCompany) {
                const listRes = await this.client.get('api/resource/Company', {
                    params: { limit_page_length: 1 }
                });
                const companies = listRes.data.data || [];
                if (companies.length > 0) {
                    targetCompany = companies[0].name;
                }
            }
            if (!targetCompany) {
                return { companyName: 'ERPNext' };
            }
            const res = await this.client.get(`api/resource/Company/${encodeURIComponent(targetCompany)}`, {
                params: {
                    fields: JSON.stringify(['name', 'company_logo', 'custom_mobile_app_icon', 'custom_splash_screen_image', 'default_currency']),
                }
            });
            const data = res.data.data || {};
            const makeAbsolute = (url) => {
                if (!url)
                    return undefined;
                if (url.startsWith('http://') || url.startsWith('https://'))
                    return url;
                const base = this.config.host.endsWith('/') ? this.config.host : `${this.config.host}/`;
                return `${base}${url.startsWith('/') ? url.slice(1) : url}`;
            };
            return {
                companyName: data.name || targetCompany,
                logoUrl: makeAbsolute(data.company_logo),
                appIconUrl: makeAbsolute(data.custom_mobile_app_icon),
                splashScreenUrl: makeAbsolute(data.custom_splash_screen_image),
                defaultCurrency: data.default_currency,
            };
        }
        catch (err) {
            console.error('Error fetching company branding:', err);
            return { companyName: companyName || 'ERPNext' };
        }
    }
}
