import { activityPage, activityQuery } from './activity-display';
import { cashPage, cashQuery } from './cashbook-display';
import type { ActivityDetail, ActivityOptions, ActivityPage, ActivityQuery, AuthUser, InventoryItemSummary, InventorySummary, LoginRequest, LoginResponse, SaleSummary, SaleInvoice, SupplierSummary, ReceivePurchaseRequest, ReceivePurchaseResponse, PurchaseSummary, ProductSearchResult, CustomerSummary, CreateSaleRequest, CreateSaleResponse, CustomerAccount, PaymentContext, ReceivePaymentRequest, PaymentReceipt, OutstandingCustomersPage, LedgerPage, ReceiptLedgerRow, CustomerInput, CustomerWithOpeningDueRequest, OpeningDueRequest, OpeningDue, SupplierDetails, ContainerSummary, PurchaseDetails, UpdateProductRequest, UpdateVariantRequest, FinanceQuery, FinancePage, FinanceEntryDetail, CreateFinanceEntry, StoreSettingsContract, AccountDetails, UpdateAccountRequest, ChangePasswordRequest, StaffAccount, StaffInput, StaffWorkSummary, MailSenderInput, MailSenderSettings, CreateSaleReturnRequest, SaleReturnSummary } from '@versity/contracts';

export class ApiError extends Error {
  constructor(message: string, public status: number, public details?: unknown) { super(message); }
}
const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
// Store identity stays fixed when this same university API changes LAN address.
export const apiStorageScope = process.env.EXPO_PUBLIC_STORE_SCOPE?.trim() || configuredUrl || '';
export const apiConfigured = !!configuredUrl;
function baseUrl() {
  if (!configuredUrl) throw new Error('Set EXPO_PUBLIC_API_URL in apps/mobile/.env, then restart Expo.');
  let parsed: URL;
  try { parsed = new URL(configuredUrl); } catch { throw new Error('The API URL must be a full http:// or https:// address ending in /api.'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/api') {
    throw new Error('Use a public API address ending in /api, without credentials or query parameters.');
  }
  if (!__DEV__ && parsed.protocol !== 'https:') throw new Error('The release app requires an HTTPS API address.');
  return configuredUrl;
}
export type ApiClient = ReturnType<typeof createApi>;
export function createApi(token: string | null, unauthorized?: (error: ApiError) => void) {
  async function request<T>(path: string, init: RequestInit = {}, invalidateOn401 = true): Promise<T> {
    const url = baseUrl();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(`${url}${path}`, {
        ...init, credentials: 'omit', signal: controller.signal,
        headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
      });
      if (!response.ok) {
        let message = response.status === 401 ? 'Your session has expired. Please sign in again.'
          : response.status === 403 ? 'Your account does not have access to this screen.' : 'The request failed. Please retry.';
        const body = await response.json().catch(() => null);
        if (typeof body?.message === 'string') message = body.message;
        else if (Array.isArray(body?.message)) message = body.message.filter((v: unknown) => typeof v === 'string').join('\n');
        const error = new ApiError(message, response.status, body);
        if (response.status === 401 && token && invalidateOn401) unauthorized?.(error);
        throw error;
      }
      return await response.json() as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new Error('Cannot reach your store. Check the API address, Wi-Fi and that the backend is running, then retry.');
    } finally { clearTimeout(timeout); }
  }
  return {
    // For file downloads that bypass fetch: the URL, auth header and the same expired-session handling.
    fileSource: (path: string) => ({
      url: `${baseUrl()}${path}`,
      headers: token ? { Authorization: `Bearer ${token}` } : {} as Record<string, string>,
      unauthorized: () => { if (token) unauthorized?.(new ApiError('Your session has expired. Please sign in again.', 401)); },
    }),
    login: (input: LoginRequest) => request<LoginResponse>('/auth/login', { method: 'POST', body: JSON.stringify(input) }),
    me: () => request<{ user: AuthUser }>('/auth/me'),
    registerPush: (pushToken: string, projectId: string) => request<{ registered: boolean }>('/auth/push-token', { method: 'POST', body: JSON.stringify({ token: pushToken, projectId }) }),
    deleteStaff: (id: string) => request<{ deleted: boolean }>(`/staff/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    staff: () => request<StaffAccount[]>('/staff'),
    staffSummary: (id: string, period: 'all' | 'month') => request<StaffWorkSummary>(`/staff/${encodeURIComponent(id)}/summary?period=${period}`),
    createStaff: (input: StaffInput) => request<StaffAccount>('/staff', { method: 'POST', body: JSON.stringify(input) }),
    updateStaff: (id: string, input: StaffInput) => request<StaffAccount>(`/staff/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }),
    account: () => request<AccountDetails>('/auth/account'),
    updateAccount: (input: UpdateAccountRequest) => request<AccountDetails>('/auth/account', { method: 'PATCH', body: JSON.stringify(input) }),
    // Wrong current password is also 401. The password screen checks /me before expiring a session.
    changePassword: (input: ChangePasswordRequest) => request<{ passwordChanged: boolean }>('/auth/change-password', { method: 'POST', body: JSON.stringify(input) }, false),
    logout: () => request<{ signedOut: boolean }>('/auth/logout', { method: 'POST' }),
    inventory: (search: string) => request<InventoryItemSummary[]>(`/inventory/items?search=${encodeURIComponent(search)}`),
    updateProduct: (id: string, input: UpdateProductRequest) => request<{ id: string; itemCode: string }>(`/inventory/items/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }),
    updateVariant: (id: string, input: UpdateVariantRequest) => request<{ id: string; color: string }>(`/inventory/variants/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }),
    sales: (search = '') => request<SaleSummary[]>(`/sales?search=${encodeURIComponent(search)}`),
    recentSales: () => request<SaleSummary[]>('/sales'),
    invoice: (id: string) => request<SaleInvoice>(`/sales/${encodeURIComponent(id)}`),
    createSaleReturn: (id: string, input: CreateSaleReturnRequest) => request<SaleReturnSummary>(`/sales/${encodeURIComponent(id)}/returns`, { method: 'POST', body: JSON.stringify(input) }),
    voidSale: (id: string, reason: string) => request<{ id: string; voided: boolean }>(`/sales/${encodeURIComponent(id)}/void`, { method: 'POST', body: JSON.stringify({ reason }) }),
    emailInvoice: (id: string) => request<{ recipient: string }>(`/sales/${encodeURIComponent(id)}/email`, { method: 'POST' }),
    products: (search = '') => request<ProductSearchResult[]>(`/products?search=${encodeURIComponent(search)}`),
    customers: (search = '') => request<CustomerSummary[]>(`/customers?search=${encodeURIComponent(search)}`),
    updateCustomer: (id: string, input: CustomerInput) => request<Pick<CustomerSummary, 'id' | 'name' | 'phone' | 'email' | 'address'>>(`/customers/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }),
    createCustomer: (input: CustomerInput) => request<Pick<CustomerSummary, 'id' | 'name' | 'phone' | 'email' | 'address'>>('/customers', { method: 'POST', body: JSON.stringify(input) }),
    createCustomerWithOpening: (input: CustomerWithOpeningDueRequest) => request<{ customerId: string; openingDue: OpeningDue }>('/customers/with-opening-due', { method: 'POST', body: JSON.stringify(input) }),
    addOpeningDue: (id: string, input: OpeningDueRequest) => request<{ customerId: string; openingDue: OpeningDue }>(`/customers/${encodeURIComponent(id)}/opening-due`, { method: 'POST', body: JSON.stringify(input) }),
    customerAccount: (id: string, page = 1) => request<CustomerAccount>(`/customers/${encodeURIComponent(id)}/account?page=${page}&pageSize=20`),
    paymentContext: (id: string) => request<PaymentContext>(`/customers/${encodeURIComponent(id)}/payment-context`),
    receipt: (customerId: string, receiptId: string) => request<PaymentReceipt>(`/customers/${encodeURIComponent(customerId)}/payment-receipts/${encodeURIComponent(receiptId)}`),
    receivePayment: (id: string, input: ReceivePaymentRequest) => request<PaymentReceipt>(`/customers/${encodeURIComponent(id)}/payments`, { method: 'POST', body: JSON.stringify(input) }),
    outstandingCustomers: (search = '', page = 1) => request<OutstandingCustomersPage>(`/payments/outstanding-customers?search=${encodeURIComponent(search)}&page=${page}&pageSize=20`),
    receipts: (search = '', page = 1) => request<LedgerPage<ReceiptLedgerRow>>(`/payments/receipts?search=${encodeURIComponent(search)}&page=${page}&pageSize=20`),
    createSale: (input: CreateSaleRequest) => request<CreateSaleResponse>('/sales', { method: 'POST', body: JSON.stringify(input) }),
    suppliers: (search = '') => request<SupplierSummary[]>(`/suppliers?search=${encodeURIComponent(search)}`),
    supplier: (id: string) => request<SupplierDetails>(`/suppliers/${encodeURIComponent(id)}`),
    containers: (search = '') => request<ContainerSummary[]>(`/containers?search=${encodeURIComponent(search)}`),
    purchase: (id: string) => request<PurchaseDetails>(`/purchases/${encodeURIComponent(id)}`),
    reversePurchase: (id: string, reason: string) => request<{ id: string; reversed: boolean }>(`/purchases/${encodeURIComponent(id)}/reverse`, { method: 'POST', body: JSON.stringify({ reason }) }),
    purchases: (search = '') => request<PurchaseSummary[]>(`/purchases?search=${encodeURIComponent(search)}`),
    receiveStock: (input: ReceivePurchaseRequest) => request<ReceivePurchaseResponse>('/purchases/receive', { method: 'POST', body: JSON.stringify(input) }),
    activity: (query: ActivityQuery = {}) => request<ActivityPage>(`/activity?${activityQuery(query)}`).then(activityPage),
    activityOptions: () => request<ActivityOptions>('/activity/options'),
    activityDetail: (id: string) => request<ActivityDetail>(`/activity/${encodeURIComponent(id)}`),
    finance: (query: FinanceQuery = {}) => request<FinancePage>(`/finance?${cashQuery(query)}`).then(cashPage),
    createFinanceEntry: (input: CreateFinanceEntry) => request<FinanceEntryDetail>('/finance/entries', { method: 'POST', headers: { 'x-versity-finance': '1' }, body: JSON.stringify(input) }),
    voidFinanceEntry: (id: string, reason: string) => request<FinanceEntryDetail>(`/finance/entries/${encodeURIComponent(id)}/void`, { method: 'POST', headers: { 'x-versity-finance': '1' }, body: JSON.stringify({ reason }) }),
    financeEntry: (id: string) => request<FinanceEntryDetail>(`/finance/entries/${encodeURIComponent(id)}`),
    settings: () => request<StoreSettingsContract>('/settings'),
    mailSender: () => request<MailSenderSettings>('/settings/mail-sender'),
    saveMailSender: (input: MailSenderInput) => request<MailSenderSettings>('/settings/mail-sender', { method: 'PUT', body: JSON.stringify(input) }),
    removeMailSender: () => request<MailSenderSettings>('/settings/mail-sender', { method: 'DELETE' }),
    testMailSender: () => request<{ sent: true; recipient: string }>('/settings/mail-sender/test', { method: 'POST' }),
    updateSettings: (input: StoreSettingsContract) => request<StoreSettingsContract>('/settings', { method: 'PUT', body: JSON.stringify(input) }),
    summary: () => request<InventorySummary>('/inventory/summary'),
  };
}
