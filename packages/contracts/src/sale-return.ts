/** Customer returns. The phone and the API share these rules so a preview matches the saved amount. */
export type SaleReturnRefundMode = "DUE_THEN_CASH" | "CASH" | "DUE_ONLY";
export type SaleReturnPaymentMethod = "CASH" | "BANK" | "MOBILE_BANKING" | "OTHER";
export type CreateSaleReturnRequest = {
  idempotencyKey: string;
  reason: string;
  refundMode: SaleReturnRefundMode;
  refundMethod?: SaleReturnPaymentMethod;
  /** The amount the person reviewed; the API rejects the return if its own calculation differs. */
  expectedAmount: number;
  lines: { saleLineId: string; quantity: number; restock: boolean }[];
};
export type SaleReturnSummary = {
  id: string;
  returnNumber: string;
  returnedAt: string;
  totalAmount: number;
  dueReduced: number;
  cashRefunded: number;
  refundMode: SaleReturnRefundMode;
  refundMethod: SaleReturnPaymentMethod | null;
  reason: string;
  creatorName: string | null;
  lines: { saleLineId: string; itemName: string; quantity: number; amount: number; restocked: boolean }[];
};
export const saleReturnModeLabels: Record<SaleReturnRefundMode, string> = {
  DUE_THEN_CASH: "Reduce due, refund the rest",
  CASH: "Refund in cash",
  DUE_ONLY: "Reduce due only",
};

export type ReturnLineState = { lineTotal: number; quantity: number; returnedBefore: number; returningNow: number };
const cents = (value: number) => BigInt(Math.round(value * 100));
const amount = (value: bigint) => Number(value) / 100;
// Rounded half up; avoids floating point for large quantities.
const share = (whole: bigint, part: bigint, of: bigint) => (of === 0n ? 0n : (2n * whole * part + of) / (2n * of));

/**
 * Value of items being returned now. Each line's value follows the share of the line
 * that has come back so far, and the sale discount applies in proportion. Values are
 * computed for everything returned before and after this return, so a sale returned
 * in parts adds up to exactly its total.
 */
export function saleReturnAmount(lines: ReturnLineState[], saleTotal: number) {
  for (const line of lines) {
    if (!Number.isInteger(line.returningNow) || line.returningNow < 0) throw new Error("Return quantities must be whole numbers.");
    if (line.returnedBefore + line.returningNow > line.quantity) throw new Error("You cannot return more than was sold.");
  }
  const subtotal = lines.reduce((sum, line) => sum + cents(line.lineTotal), 0n);
  const total = cents(saleTotal);
  const valueAt = (key: "before" | "after") => {
    const gross = lines.reduce((sum, line) => {
      const count = key === "before" ? line.returnedBefore : line.returnedBefore + line.returningNow;
      return sum + share(cents(line.lineTotal), BigInt(count), BigInt(line.quantity));
    }, 0n);
    return subtotal === 0n ? 0n : (gross * total) / subtotal;
  };
  const now = valueAt("after") - valueAt("before");
  // Split this return across its lines by their gross share; the last line takes the remainder.
  const gross = lines.map((line) => share(cents(line.lineTotal), BigInt(line.returnedBefore + line.returningNow), BigInt(line.quantity)) - share(cents(line.lineTotal), BigInt(line.returnedBefore), BigInt(line.quantity)));
  const grossTotal = gross.reduce((sum, value) => sum + value, 0n);
  const perLine = gross.map((value) => (grossTotal === 0n ? 0n : (now * value) / grossTotal));
  const last = perLine.reduce((index, _value, i) => (gross[i] > 0n ? i : index), -1);
  if (last >= 0) perLine[last] += now - perLine.reduce((sum, value) => sum + value, 0n);
  return { amount: amount(now), lines: perLine.map(amount) };
}

/**
 * How a return settles: part of it lowers the invoice due, part goes back as cash.
 * paidNet is money kept on the invoice so far (paid minus earlier refunds).
 */
export function saleReturnSettlement(mode: SaleReturnRefundMode, returnAmount: number, due: number, paidNet: number) {
  const value = cents(returnAmount), dueCents = cents(Math.max(due, 0)), paidCents = cents(Math.max(paidNet, 0));
  let reduced: bigint;
  if (mode === "DUE_ONLY") {
    if (value > dueCents) throw new Error("This return is worth more than the invoice due. Choose a refund option.");
    reduced = value;
  } else if (mode === "DUE_THEN_CASH") reduced = value < dueCents ? value : dueCents;
  else reduced = value - (value < paidCents ? value : paidCents);
  return { dueReduced: amount(reduced), cashRefunded: amount(value - reduced) };
}
