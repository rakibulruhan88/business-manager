import type { ContainerSummary, InventoryItemSummary, PurchaseSummary } from '@versity/contracts';
export function purchaseStatus(status: string) {
  return status === 'CANCELLED' ? 'Reversed' : status === 'RECEIVED' ? 'Received' : status.replaceAll('_', ' ');
}
export function containerMatch(rows: ContainerSummary[], id: string) {
  // Names are search hints only; the route's relational ID remains authoritative.
  return rows.find(row => row.id === id);
}
export function containerPurchases(rows: PurchaseSummary[], number: string) {
  return rows.filter(row => row.containerNumber === number);
}
export function containerStock(items: InventoryItemSummary[], number: string) {
  return items.flatMap(item => item.variants.flatMap(variant => {
    const batches = variant.batches.filter(batch => batch.containerNumber === number);
    return batches.length ? [{ productId: item.productId, itemCode: item.itemCode, name: item.name, variantId: variant.variantId, color: variant.color,
      quantity: batches.reduce((sum, batch) => sum + batch.availableQuantity, 0), meter: Number(batches.reduce((sum, batch) => sum + batch.availableMeter, 0).toFixed(2)) }] : [];
  }));
}
export function fileSize(bytes: number) { return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`; }
