import { saleMoneyCents, type InventoryItemSummary, type UpdateProductRequest, type UpdateVariantRequest } from '@versity/contracts';
import { moneyInput, normalizedCode } from './purchase-draft';
export type ProductEditDraft = { itemCode: string; name: string; category: string; description: string; price: string };
export const cleanText = (value?: string | null) => value?.trim().replace(/\s+/g, ' ') || '';
export function productEditDraft(product: InventoryItemSummary): ProductEditDraft {
  return { itemCode: product.itemCode, name: product.name ?? '', category: product.category ?? '', description: product.description ?? '', price: product.defaultPrice == null ? '' : String(product.defaultPrice) };
}
export function productUpdate(draft: ProductEditDraft): UpdateProductRequest {
  if (!cleanText(draft.itemCode)) throw new Error('Enter an SKU / item code.');
  return { itemCode: cleanText(draft.itemCode), name: cleanText(draft.name), category: cleanText(draft.category), description: cleanText(draft.description),
    ...(draft.price.trim() ? { defaultPrice: moneyInput(draft.price, 'Selling price / unit') } : {}),
  };
}
export function variantUpdate(product: InventoryItemSummary, variantId: string, label: string): UpdateVariantRequest {
  const color = cleanText(label);
  if (!color) throw new Error('Enter a variant label.');
  if (!product.variants.some(row => row.variantId === variantId)) throw new Error('This variant is no longer available.');
  if (product.variants.some(row => row.variantId !== variantId && normalizedCode(row.color) === normalizedCode(color))) throw new Error('This variant label already exists on this product.');
  return { color };
}
export function masterUnchanged(before: InventoryItemSummary, after: InventoryItemSummary) {
  return before.productId === after.productId && (['itemCode', 'name', 'category', 'description'] as const).every(key => cleanText(before[key]) === cleanText(after[key]))
    && (before.defaultPrice ?? null) === (after.defaultPrice ?? null);
}
export function matchesProductUpdate(product: InventoryItemSummary, update: UpdateProductRequest) {
  return cleanText(product.itemCode) === cleanText(update.itemCode) && cleanText(product.name) === cleanText(update.name)
    && (update.category === undefined || cleanText(product.category) === cleanText(update.category))
    && (update.description === undefined || cleanText(product.description) === cleanText(update.description))
    && (update.defaultPrice === undefined || (product.defaultPrice != null && saleMoneyCents(product.defaultPrice) === saleMoneyCents(update.defaultPrice)));
}
export async function findProduct(load: (search: string) => Promise<InventoryItemSummary[]>, id: string, hints: string[]) {
  // Query real SKU hints, but choose only the immutable product ID.
  const queries = [...new Set(hints.map(value => value.trim()).filter(Boolean))];
  if (!queries.length) queries.push('');
  for (const hint of queries) {
    const rows = await load(hint);
    const product = rows.find(row => row.productId === id);
    if (product) return product;
  }
  throw new Error('This product was not found in the returned matches. Its SKU may have changed or it may be archived. Refresh Inventory and open it again.');
}
