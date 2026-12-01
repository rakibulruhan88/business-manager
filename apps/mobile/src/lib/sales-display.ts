import type { SaleInvoiceLine } from '@versity/contracts';

export type SalesFilter = 'all' | 'due' | 'paid' | 'voided';
export function saleState(sale: { status: string; dueAmount: number }): SalesFilter | 'other' {
  if (sale.status === 'VOIDED') return 'voided';
  if (sale.status !== 'COMPLETED') return 'other';
  return sale.dueAmount > 0 ? 'due' : 'paid';
}
export function saleDate(value: string, compact = false) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short',
    ...(compact ? {} : { year: 'numeric' as const }), hour: 'numeric', minute: '2-digit', hour12: true }).format(date);
}
export function documentAmount(value: number, symbol = '৳') {
  return `${symbol}${value.toLocaleString('en-BD', { maximumFractionDigits: 2, minimumFractionDigits: value % 1 ? 2 : 0 })}`;
}
export function linePricing(line: SaleInvoiceLine, symbol: string) {
  if (line.mode === 'BY_METER') {
    const meter = line.meterSold == null ? 'Meter not recorded' : `${line.meterSold} m`;
    return line.unitPricePerMeter == null ? `${meter} · Rate not recorded` : `${meter} × ${documentAmount(line.unitPricePerMeter, symbol)} / m`;
  }
  return line.unitPrice == null ? `${line.quantity} units · Unit price not recorded`
    : `${line.quantity} units × ${documentAmount(line.unitPrice, symbol)}`;
}
export function paymentMethod(method: string) {
  return ({ CASH: 'Cash', BANK: 'Bank', MOBILE_BANKING: 'Mobile banking', OTHER: 'Other' } as Record<string, string>)[method] ?? method;
}
