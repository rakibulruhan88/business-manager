/** Shared API contracts for Versity Business Management clients. */
export type InventorySummary = {
  totalItems: number;
  totalQuantity: number;
  totalMeters: number;
  openUnits: number;
  totalCustomerDue: number;
  todaySales: number;
};
export type InventoryBatchSummary = {
  batchId: string;
  containerNumber: string;
  availableQuantity: number;
  availableMeter: number;
};
export type InventoryColorVariant = {
  variantId: string;
  color: string;
  totalQuantity: number;
  totalMeters: number;
  openUnits: number;
  quantity: never[];
  batches: InventoryBatchSummary[];
};
export type InventoryItemSummary = {
  category?: string | null;
  defaultPrice?: number | null;
  productId: string;
  itemCode: string;
  name: string | null;
  description: string | null;
  totalQuantity: number;
  totalMeters: number;
  colorCount: number;
  containerCount: number;
  variants: InventoryColorVariant[];
};
export type UpdateProductRequest = {
  category?: string;
  defaultPrice?: number;
  itemCode: string;
  name?: string;
  description?: string;
};
export type UpdateVariantRequest = {
  color: string;
};
export type HealthResponse = {
  status: "ok";
  service: "versity-inventory-api";
  timestamp: string;
};
export type SupplierSummary = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  archivedAt: string | null;
  purchaseCount: number;
  totalPurchases: number;
  /** Active Cashbook supplier payments; omitted without finance-view access. */
  totalPaidToSupplier?: number;
  supplierPaymentCount?: number;
};
export type SupplierPurchaseHistory = {
  id: string;
  purchaseNumber: string;
  containerId: string;
  containerNumber: string;
  status: string;
  purchasedAt: string;
  totalAmount: number;
  totalQuantity: number;
  totalMeters: number;
};
export type SupplierShipment = {
  id: string;
  containerNumber: string;
  status: string;
  shippedAt: string | null;
  receivedAt: string | null;
  purchaseId: string | null;
};
export type SupplierDetails = SupplierSummary & {
  recentPurchases: SupplierPurchaseHistory[];
  purchaseHistory: SupplierPurchaseHistory[];
  shipments: SupplierShipment[];
  recentSupplierPayments?: {
    id: string;
    occurredAt: string;
    amount: number;
    method: string;
    reference: string | null;
  }[];
};
export type CustomerSummary = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  totalSales: number;
  totalPaid: number;
  totalDue: number;
  openingDue?: OpeningDue | null;
};
export type PaymentHistory = {
  receiptId?: string;
  receiptNumber?: string;
  allocations?: PaymentReceiptAllocation[];
  id: string;
  receivedAt: string;
  amount: number;
  method: string;
  reference: string | null;
  notes: string | null;
  invoiceNumber: string | null;
  saleId: string | null;
};
export type CustomerDetails = CustomerSummary & {
  payments: PaymentHistory[];
  sales: SaleSummary[];
};
export type ContainerSummary = {
  documents?: PurchaseDocumentSummary[];
  id: string;
  containerNumber: string;
  supplierName: string;
  status: string;
  receivedAt: string | null;
  totalItems: number;
  totalQuantity: number;
  totalMeters: number;
  notes: string | null;
};
export type SaleSummary = {
  id: string;
  invoiceNumber: string;
  customerName: string;
  soldAt: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  status: string;
};
export type PurchaseSummary = {
  documents?: PurchaseDocumentSummary[];
  id: string;
  purchaseNumber: string;
  supplierName: string;
  containerNumber: string;
  purchasedAt: string;
  totalQuantity: number;
  totalMeters: number;
  status: string;
};
export type CustomerInput = {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
};
export type ContainerUpdateInput = { containerNumber: string; notes?: string };
export type ProductSearchResult = {
  category?: string | null;
  defaultPrice?: number | null;
  productId: string;
  variantId: string;
  itemCode: string;
  name: string | null;
  description: string | null;
  color: string | null;
  availableQuantity: number;
  availableMeter: number;
};
export type SupplierInput = {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
};
export type InlinePartyInput = {
  id?: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
};
export type CreateSupplierRequest = SupplierInput;
export type ReceivePurchaseColor = {
  unitCost?: number;
  color: string;
  quantity: number;
  totalMeter?: number;
};
export type ReceivePurchaseItem = {
  name?: string;
  category?: string;
  defaultPrice?: number;
  itemCode: string;
  description?: string;
  colors: ReceivePurchaseColor[];
};
export type ReceivePurchaseRequest = {
  purchaseNumber: string;
  supplierId?: string;
  supplier?: InlinePartyInput;
  containerNumber: string;
  purchasedAt: string;
  notes?: string;
  items: ReceivePurchaseItem[];
};
export type ReceivePurchaseResponse = {
  id: string;
  purchaseNumber: string;
  containerNumber: string;
  totalQuantity: number;
  totalMeter: number;
  reusedItemCodes: string[];
};
export type SaleMode = "BY_UNIT" | "BY_METER";
export type CreateSaleLine = {
  /** Omitted mode keeps the existing Roll flow. */
  mode?: SaleMode;
  variantId: string;
  quantity: number;
  meterSold?: number;
  unitPrice?: number;
  unitPricePerMeter?: number;
  /** Optional legacy client total is ignored; the API always calculates the amount. */
  lineTotal?: number;
};
export type CreateSaleRequest = {
  customerId?: string;
  customer?: InlinePartyInput;
  soldAt: string;
  discountAmount: number;
  receivedAmount: number;
  paymentMethod?: "CASH" | "BANK" | "MOBILE_BANKING" | "OTHER";
  emailInvoice?: boolean;
  notes?: string;
  lines: CreateSaleLine[];
};
export type CreateSaleResponse = {
  id: string;
  invoiceNumber: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  receivedAmount: number;
  paidAmount: number;
  dueAmount: number;
  changeAmount: number;
  emailStatus?: "sent" | "failed" | "not_requested";
  emailRecipient?: string | null;
};
export type SaleInvoiceLine = {
  mode?: SaleMode;
  unitPricePerMeter?: number | null;
  id: string;
  itemCode: string;
  itemName: string | null;
  description: string | null;
  color: string;
  quantity: number;
  meterSold: number | null;
  unitPrice: number | null;
  lineTotal: number;
  /** Units of this line already returned by the customer. */
  returnedQuantity?: number;
};
export type SaleInvoice = {
  creatorName?: string | null;
  id: string;
  invoiceNumber: string;
  soldAt: string;
  status: string;
  voidedAt: string | null;
  voidReason: string | null;
  customerId: string;
  currentCustomerEmail: string | null;
  previousOutstandingBeforeSale?: number | null;
  outstandingAfterSale?: number | null;
  customer: {
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
  };
  lines: SaleInvoiceLine[];
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  receivedAmount: number;
  paidAmount: number;
  dueAmount: number;
  changeAmount: number;
  notes: string | null;
  settings: StoreSettingsContract;
  payments: PaymentHistory[];
  lastEmailedAt: string | null;
  /** Value of returned items and the part paid back in cash. dueAmount already includes both. */
  returnedAmount?: number;
  refundedAmount?: number;
  returns?: import("./sale-return.js").SaleReturnSummary[];
};
export type ReceivePaymentRequest = {
  idempotencyKey: string;
  paidAt: string;
  allocationMode: "AUTO" | "MANUAL";
  allocations?: { saleId?: string; openingBalanceId?: string; amount: number; expectedDue: number }[];
  expectedOutstanding: number;
  amount: number;
  method?: "CASH" | "BANK" | "MOBILE_BANKING" | "OTHER";
  reference?: string;
  notes?: string;
};
export type StockAdjustmentRequest = {
  variantId: string;
  quantityChange: number;
  meterChange: number;
  reason: string;
};
export type VoidSaleRequest = { reason: string };
export type ReversePurchaseRequest = { reason: string };
export type AuthUser = {
  permissions?: import("./access.js").Permission[];
  sessionVersion?: number;
  id: string;
  name: string;
  username: string | null;
  email: string | null;
  role: string;
};
// Owner-only invoice email sender. The app password is write-only and never returned.
export type MailSenderSettings = {
  source: "store" | "environment" | "none";
  fromEmail: string | null;
  smtpHost: string;
  smtpPort: number;
  updatedAt: string | null;
};
export type MailSenderInput = { fromEmail: string; appPassword?: string; smtpHost?: string; smtpPort?: number };
export type LoginRequest = { identifier: string; password: string };
export type LoginResponse = { user: AuthUser; token: string };
export type AccountDetails = Pick<AuthUser, "name" | "username" | "email">;
export type UpdateAccountRequest = { email?: string };
export type ChangePasswordRequest = {
  currentPassword: string;
  newPassword: string;
};
export type GlobalSearchGroup = {
  type: "product" | "sale" | "purchase" | "container" | "customer" | "supplier";
  id: string;
  title: string;
  subtitle: string;
  path: string;
};
export type StoreSettingsContract = {
  storeName: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  storePhone: string | null;
  storeEmail: string | null;
  storeAddress: string | null;
  currency: string;
  currencySymbol: string;
  invoicePrefix: string;
  defaultPaymentMethod: string;
  lowStockQuantityThreshold: number;
  lowStockMeterThreshold: number;
  brandAccent: string;
  /** Days after a sale when returns are still allowed; null means no limit. */
  returnWindowDays?: number | null;
};


export type InvoiceImportStatus = "UPLOADED" | "PARSING" | "REVIEW" | "FAILED" | "CONFIRMED" | "EXPIRED";
export type InvoiceParsingMethod = "PDF_TEXT" | "OCR" | "HYBRID";
export type InvoiceImportIssue = {
  code: string;
  message: string;
  field?: string;
  page?: number;
  line?: number;
};
export type InvoiceImportColor = {
  color: string;
  quantity: number | null;
  meter: number | null;
  matchedVariantId: string | null;
  matchStatus: "NEW" | "MATCHED" | "AMBIGUOUS";
  source: { page: number; line: number; method: "PDF_TEXT" | "OCR" } | null;
};
export type InvoiceImportItem = {
  itemCode: string;
  description: string | null;
  matchedProductId: string | null;
  existingDescription: string | null;
  matchStatus: "NEW" | "MATCHED" | "DESCRIPTION_CONFLICT";
  descriptionMissingInExisting: boolean;
  colors: InvoiceImportColor[];
};
export type InvoiceImportUnassignedRow = {
  itemCode: string | null;
  description: string | null;
  color: string | null;
  quantity: number | null;
  meter: number | null;
  text: string;
  reason: string;
  source: NonNullable<InvoiceImportColor["source"]>;
};
export type InvoiceImportReview = {
  purchasedAt?: string | null;
  purchaseNumber?: string | null;
  parserVersion: number;
  draftId: string;
  parsingMethod: InvoiceParsingMethod;
  supplier: {
    detectedName: string | null;
    phone: string | null;
    address: string | null;
    contactPerson: string | null;
    fax: string | null;
    matchedSupplierId: string | null;
    matchStatus: "NEW" | "MATCHED" | "AMBIGUOUS" | "NOT_DETECTED";
  };
  containerNumber: string | null;
  items: InvoiceImportItem[];
  unassignedRows: InvoiceImportUnassignedRow[];
  invoiceTotals: { quantity: number | null; meter: number | null };
  verifiedInvoiceTotals?: { quantity: number; meter: number; confirmed: true };
  parsedTotals: { quantity: number; meter: number };
  totalsMatch: { quantity: boolean | null; meter: boolean | null };
  validationPassed: boolean;
  warnings: InvoiceImportIssue[];
};
// Calculated totals and matching metadata remain server-owned. Manual invoice
// totals require explicit verification and are retained separately from extraction.
export type InvoiceImportReviewInput = {
  purchasedAt?: string | null;
  purchaseNumber?: string | null;
  verifiedInvoiceTotals?: { quantity: number; meter: number; confirmed: true };
  supplier: { name: string; phone: string | null; fax: string | null; address: string | null; contactPerson: string | null };
  containerNumber: string;
  items: {
    itemCode: string;
    description: string | null;
    colors: { color: string; quantity: number | null; meter: number | null; sourceRow?: { item: number; color: number } }[];
  }[];
};
export type InvoiceImportDraftResponse = {
  confirmedPurchaseId?: string | null;
  originalExtractedData: InvoiceImportReview | null;
  hasReviewedChanges: boolean;
  validationPassed: boolean;
  readyForConfirmation: boolean;
  blockingIssues: InvoiceImportIssue[];
  id: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  status: InvoiceImportStatus;
  parsingMethod: InvoiceParsingMethod | null;
  review: InvoiceImportReview | null;
  requiresReparse: boolean;
  warnings: InvoiceImportIssue[];
  errors: InvoiceImportIssue[];
  createdAt: string;
  expiresAt: string;
};
export type InvoiceImportUploadResponse = InvoiceImportDraftResponse & {
  duplicateFile: boolean;
  previousDraftId: string | null;
};
export type InvoiceImportLimits = { maxFileBytes: number; supportedMimeTypes: string[] };

export type PurchaseDocumentSummary = {
  id: string; purchaseId: string; containerId: string; documentType: "COMMERCIAL_INVOICE";
  originalFileName: string; mimeType: string; fileSize: number; sha256Hash: string; createdAt: string;
};
export type PurchaseDetails = PurchaseSummary & {
  containerId: string;
  documents: PurchaseDocumentSummary[];
  // unitCost is null when no cost was entered; a zero lineTotal means no cost was recorded.
  lines: { id: string; itemCode: string; itemName: string | null; description: string | null; color: string; quantity: number; meter: number; unitCost?: number | null; lineTotal?: number }[];
};
export type InvoiceImportConfirmationResponse = {
  purchase: ReceivePurchaseResponse; containerId: string; document: PurchaseDocumentSummary;
  itemCount: number; colorCount: number; alreadyConfirmed: boolean; purchaseStatus: string;
};
// The existing editable manual reference default, shared with import review.
export function defaultPurchaseNumber(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `PUR-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}
export function validPurchaseDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number(value.slice(0, 4)) < 1900) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export type SalesLedgerQuery = {
  search?: string; customer?: string; phone?: string; customerId?: string;
  invoice?: string; product?: string;
  date?: "today" | "yesterday" | "week" | "month" | "specific" | "range";
  from?: string; to?: string;
  status?: "PAID" | "PARTIAL" | "UNPAID" | "VOIDED";
  method?: "CASH" | "BANK" | "MOBILE_BANKING" | "OTHER";
  minTotal?: number; maxTotal?: number; minDue?: number; maxDue?: number;
  sort?: "newest" | "oldest" | "highest-total" | "lowest-total" | "highest-due";
  page?: number; pageSize?: number;
};
export type SalesLedgerRow = SaleSummary & { customerId: string; customerPhone: string | null };
export type LedgerPage<T> = { items: T[]; page: number; pageSize: number; total: number };
export type CustomerAccount = CustomerSummary & {
  sales: LedgerPage<SalesLedgerRow>;
  outstandingInvoices: LedgerPage<SalesLedgerRow>;
  payments: LedgerPage<PaymentHistory>;
};
export const SALES_BUSINESS_TIMEZONE = "Asia/Dhaka";

export {
  normalizeCustomerPhone,
  customerPhoneError,
  CUSTOMER_PHONE_ERROR,
} from "./customer-phone.js";
export type CustomerPhoneConflict = {
  code: "CUSTOMER_PHONE_CONFLICT";
  message: string;
  existingCustomer: {
    id: string;
    name: string;
    phone: string | null;
    archived: boolean;
  };
};

export { meterSaleLineAmount, saleLineAmount, saleMoneyCents, MAX_SALE_AMOUNT } from "./sale-pricing.js";

export type PaymentReceiptAllocation = {
  saleId: string | null; invoiceNumber: string | null; soldAt: string;
  openingBalanceId?: string | null; sourceKind?: "SALE" | "OPENING";
  amount: number; previousDue: number; remainingDue: number;
};
export type PaymentReceipt = {
  creatorName?: string | null;
  id: string; receiptNumber: string; customerId: string;
  customerName: string; customerPhone: string | null;
  totalAmount: number; method: string; reference: string | null; notes: string | null;
  paidAt: string; createdAt: string;
  outstandingBefore: number; outstandingAfter: number;
  allocations: PaymentReceiptAllocation[];
};
export type PaymentContext = {
  customerId: string; customerName: string; customerPhone: string | null;
  outstanding: number; invoices: SaleSummary[];
  sources?: PaymentDueSource[];
};

export type OpeningDue = {
  id: string; originalAmount: number; paidAmount: number; remainingDue: number;
  balanceAsOf: string; note: string | null; createdAt: string;
};
export type OpeningDueRequest = {
  amount: number; balanceAsOf: string; note?: string; idempotencyKey: string;
};
export type CustomerWithOpeningDueRequest = CustomerInput & { openingDue: OpeningDueRequest };
export type PaymentDueSource = {
  id: string; sourceKind: "SALE" | "OPENING";
  saleId: string | null; openingBalanceId: string | null;
  invoiceNumber: string | null; soldAt: string;
  totalAmount: number; paidAmount: number; dueAmount: number;
};
export type OutstandingCustomerRow = Pick<CustomerSummary, "id" | "name" | "phone" | "totalDue"> & {
  oldestDueInvoice: { id: string; invoiceNumber: string | null; soldAt: string; sourceKind: "SALE" | "OPENING" };
  lastSoldAt: string | null;
};
export type OutstandingCustomersPage = LedgerPage<OutstandingCustomerRow> & { totalOutstanding: number };
export type ReceiptLedgerRow = Pick<PaymentReceipt, "id" | "receiptNumber" | "customerId" | "customerName" | "customerPhone" | "paidAt" | "method" | "totalAmount">;
export type PaymentListQuery = { search?: string; page?: number; pageSize?: number };

export * from './finance.js';

export * from './activity.js';

export * from "./access.js";

export * from "./invoice-document.js";
export * from "./sale-return.js";
