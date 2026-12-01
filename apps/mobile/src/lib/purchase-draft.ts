import { MAX_SALE_AMOUNT, saleMoneyCents, type InventoryItemSummary, type ReceivePurchaseRequest } from '@versity/contracts';

export type StockVariantDraft = { color: string; quantity: string; cost: string; meter: string };
export type StockItemDraft = {
  key: number; productId?: string; itemCode: string; name: string; category: string; description: string;
  sellingPrice: string; variants: StockVariantDraft[];
};
export type StockReceiptDraft = { purchaseNumber: string; containerNumber: string; date: string; supplierId?: string; supplierName: string; supplierPhone: string; notes: string };
export const emptyVariant = (): StockVariantDraft => ({ color: 'Standard', quantity: '', cost: '', meter: '' });
export function stockItem(key: number, product?: InventoryItemSummary): StockItemDraft {
  return { key, productId: product?.productId, itemCode: product?.itemCode ?? '', name: product?.name ?? '',
    category: product?.category ?? '', description: product?.description ?? '',
    sellingPrice: product?.defaultPrice == null ? '' : String(product.defaultPrice),
    variants: [{ ...emptyVariant(), color: product?.variants[0]?.color ?? 'Standard' }] };
}
export function refreshStockItem(item: StockItemDraft, product: InventoryItemSummary): StockItemDraft {
  return { ...stockItem(item.key, product), variants: item.variants };
}
export function normalizedCode(value: string) { return value.trim().replace(/\s+/g, '').toUpperCase(); }
export function moneyInput(value: string, label: string): number {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) throw new Error(`${label}: enter an amount with up to 2 decimal places.`);
  const number = Number(value);
  saleMoneyCents(number);
  return number;
}
export function purchaseItems(items: StockItemDraft[]): ReceivePurchaseRequest['items'] {
  if (!items.length) throw new Error('Add at least one product.');
  const codes = new Set<string>();
  return items.map((item, index) => {
    const label = `Item ${index + 1}`;
    const code = normalizedCode(item.itemCode);
    if (!code) throw new Error(`${label}: enter the SKU / item code.`);
    if (codes.has(code)) throw new Error(`${label}: this SKU is already included. Add its variants to the same item.`);
    codes.add(code);
    if (!item.productId && !item.name.trim()) throw new Error(`${label}: enter the product name.`);
    const variants = new Set<string>();
    if (!item.variants.length) throw new Error(`${label}: add a variant.`);
    return {
      itemCode: item.itemCode.trim(), name: item.name.trim() || undefined, category: item.category.trim() || undefined,
      description: item.description.trim() || undefined,
      // Receiving a batch must not silently overwrite an existing product master.
      ...(!item.productId ? { defaultPrice: moneyInput(item.sellingPrice, `${label} selling price / unit`) } : {}),
      colors: item.variants.map((variant, vi) => {
        const row = `${label}, variant ${vi + 1}`;
        const color = normalizedCode(variant.color);
        if (!color || variants.has(color)) throw new Error(`${row}: enter a distinct variant label.`);
        variants.add(color);
        const quantity = Number(variant.quantity);
        if (!/^\d+$/.test(variant.quantity.trim()) || !Number.isInteger(quantity) || quantity < 1 || quantity > 2147483647)
          throw new Error(`${row}: enter whole units between 1 and 2,147,483,647.`);
        const unitCost = moneyInput(variant.cost, `${row} purchase price / unit`);
        if (unitCost > 9999999999.99) throw new Error(`${row}: purchase price exceeds the supported storage limit.`);
        const totalMeter = variant.meter.trim() ? moneyInput(variant.meter, `${row} meter`) : 0;
        if (totalMeter > 9999999999.99) throw new Error(`${row}: meter exceeds the supported limit.`);
        return { color: variant.color.trim(), quantity, unitCost, totalMeter };
      }),
    };
  });
}
export function purchasePreview(items: ReceivePurchaseRequest['items']) {
  let cost = 0n; let quantity = 0;
  for (const item of items) for (const variant of item.colors) {
    cost += saleMoneyCents(variant.unitCost ?? 0) * BigInt(variant.quantity);
    quantity += variant.quantity;
  }
  if (cost > saleMoneyCents(MAX_SALE_AMOUNT)) throw new Error('Total purchase cost exceeds the supported limit.');
  if (!Number.isSafeInteger(quantity)) throw new Error('Total quantity exceeds the supported limit.');
  return { cost: Number(cost) / 100, quantity, variants: items.reduce((sum, item) => sum + item.colors.length, 0) };
}
export function receiptDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Enter the receipt date as YYYY-MM-DD.');
  const parsed = new Date(`${value}T12:00:00+06:00`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new Error('Enter a valid receipt date.');
  return parsed.toISOString();
}
export function purchaseRequest(items: StockItemDraft[], receipt: StockReceiptDraft): ReceivePurchaseRequest {
  const parsed = purchaseItems(items);
  purchasePreview(parsed);
  if (!receipt.purchaseNumber.trim()) throw new Error('Enter the supplier invoice / receipt number.');
  if (!receipt.containerNumber.trim()) throw new Error('Enter a unique batch / container number.');
  if (!receipt.supplierId && !receipt.supplierName.trim()) throw new Error('Choose a supplier or enter a supplier name.');
  return { purchaseNumber: receipt.purchaseNumber.trim(), containerNumber: receipt.containerNumber.trim(), purchasedAt: receiptDate(receipt.date),
    ...(receipt.supplierId ? { supplierId: receipt.supplierId } : { supplier: { name: receipt.supplierName.trim(), phone: receipt.supplierPhone.trim() || undefined } }),
    notes: receipt.notes.trim() || undefined, items: parsed };
}
