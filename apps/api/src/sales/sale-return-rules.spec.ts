import { saleReturnAmount, saleReturnSettlement } from '@versity/contracts';

describe('sale return value', () => {
  it('returns the plain line value when the sale has no discount', () => {
    const result = saleReturnAmount([{ lineTotal: 1300, quantity: 2, returnedBefore: 0, returningNow: 1 }], 1300);
    expect(result).toEqual({ amount: 650, lines: [650] });
  });
  it('shares the sale discount across returned items', () => {
    // 2 x 650 + 3 x 550 = 2950, discount 295 (10%), total 2655.
    const lines = [{ lineTotal: 1300, quantity: 2, returnedBefore: 0, returningNow: 1 }, { lineTotal: 1650, quantity: 3, returnedBefore: 0, returningNow: 0 }];
    expect(saleReturnAmount(lines, 2655).amount).toBe(585);
  });
  it('adds up to exactly the invoice total when returned in awkward parts', () => {
    const base = [{ lineTotal: 100, quantity: 3 }, { lineTotal: 0.1, quantity: 1 }];
    const total = 93.37;
    let returned = [0, 0];
    let sum = 0;
    for (const step of [[1, 0], [1, 1], [1, 0]]) {
      const result = saleReturnAmount(base.map((line, i) => ({ ...line, returnedBefore: returned[i], returningNow: step[i] })), total);
      expect(result.lines.reduce((a, b) => a + b, 0)).toBeCloseTo(result.amount, 2);
      sum = Math.round((sum + result.amount) * 100) / 100;
      returned = returned.map((value, i) => value + step[i]);
    }
    expect(sum).toBe(total);
  });
  it('refuses fractional or more than sold quantities', () => {
    expect(() => saleReturnAmount([{ lineTotal: 10, quantity: 2, returnedBefore: 1, returningNow: 2 }], 10)).toThrow(/more than was sold/);
    expect(() => saleReturnAmount([{ lineTotal: 10, quantity: 2, returnedBefore: 0, returningNow: 0.5 }], 10)).toThrow(/whole numbers/);
  });
});

describe('sale return settlement', () => {
  it('reduces the due first, then refunds the rest in cash', () => {
    expect(saleReturnSettlement('DUE_THEN_CASH', 500, 300, 700)).toEqual({ dueReduced: 300, cashRefunded: 200 });
    expect(saleReturnSettlement('DUE_THEN_CASH', 200, 300, 700)).toEqual({ dueReduced: 200, cashRefunded: 0 });
  });
  it('refunds in cash up to what was paid, and lowers the due with any rest', () => {
    expect(saleReturnSettlement('CASH', 500, 300, 700)).toEqual({ dueReduced: 0, cashRefunded: 500 });
    expect(saleReturnSettlement('CASH', 500, 300, 200)).toEqual({ dueReduced: 300, cashRefunded: 200 });
  });
  it('can only lower the due, never pay out', () => {
    expect(saleReturnSettlement('DUE_ONLY', 300, 300, 700)).toEqual({ dueReduced: 300, cashRefunded: 0 });
    expect(() => saleReturnSettlement('DUE_ONLY', 301, 300, 700)).toThrow(/worth more than the invoice due/);
  });
});
