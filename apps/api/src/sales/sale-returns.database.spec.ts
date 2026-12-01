import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import type { CreateSaleReturnRequest } from '@versity/contracts';
import { PrismaClient } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { readAccountTotals } from '../customers/account-balances.js';
import { readFinance } from '../finance/finance-ledger.js';
import { SalesService } from './sales.service.js';
import { SaleReturnsService } from './sale-returns.service.js';
import type { CreateSaleDto } from './sale.dto.js';

describe('customer returns PostgreSQL behaviour', () => {
  const schema = `sale_returns_${randomUUID().replaceAll('-', '')}`;
  const url = process.env.DATABASE_URL ?? 'postgresql://versity:versity_local_password@localhost:5443/versity_business_management';
  const admin = new PrismaClient({ adapter: new PrismaPg(url) });
  let client: PrismaClient, sales: SalesService, returns: SaleReturnsService;
  let customerId: string, variantId: string, containerId: string, actorId: string;
  const tables = ['CustomerOpeningBalance', 'CustomerPaymentReceipt', 'CustomerPaymentAllocation', 'Customer', 'Sale', 'Payment', 'SaleLine', 'Product', 'ProductVariant', 'InventoryBatch', 'Container', 'Supplier', 'StoreSettings', 'SaleBatchAllocation', 'StockMovement', 'InvoiceEmailLog', 'AuditLog', 'User', 'SaleReturn', 'SaleReturnLine', 'SaleReturnAllocation', 'FinancialEntry', 'Purchase'];
  beforeAll(async () => {
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    for (const table of tables) await admin.$executeRawUnsafe(`CREATE TABLE "${schema}"."${table}" (LIKE public."${table}" INCLUDING ALL)`);
    const enums = await admin.$queryRaw<{ name: string; labels: string[] }[]>`SELECT t.typname::text AS name, array_agg(e.enumlabel::text ORDER BY e.enumsortorder) AS labels FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' GROUP BY t.typname`;
    for (const type of enums) await admin.$executeRawUnsafe(`CREATE TYPE "${schema}"."${type.name}" AS ENUM (${type.labels.map((label) => "'" + label.replaceAll("'", "''") + "'").join(',')})`);
    const columns = await admin.$queryRaw<{ table_name: string; column_name: string; udt_name: string; column_default: string | null }[]>`SELECT table_name::text,column_name::text,udt_name::text,column_default::text FROM information_schema.columns WHERE table_schema='public' AND data_type='USER-DEFINED'`;
    for (const c of columns.filter((c) => tables.includes(c.table_name))) {
      const target = `"${schema}"."${c.table_name}"`, col = `"${c.column_name}"`;
      await admin.$executeRawUnsafe(`ALTER TABLE ${target} ALTER COLUMN ${col} DROP DEFAULT`);
      await admin.$executeRawUnsafe(`ALTER TABLE ${target} ALTER COLUMN ${col} TYPE "${schema}"."${c.udt_name}" USING ${col}::text::"${schema}"."${c.udt_name}"`);
      const label = c.column_default?.match(/'([^']+)'/)?.[1];
      if (label) await admin.$executeRawUnsafe(`ALTER TABLE ${target} ALTER COLUMN ${col} SET DEFAULT '${label.replaceAll("'", "''")}'::"${schema}"."${c.udt_name}"`);
    }
    await admin.$executeRawUnsafe(`CREATE SEQUENCE "${schema}"."sale_return_sequence"`);
    const scoped = new URL(url);
    scoped.searchParams.set('options', `-c search_path=${schema}`);
    client = new PrismaClient({ adapter: new PrismaPg(scoped.toString(), { schema }) });
    sales = new SalesService(client as PrismaService);
    returns = new SaleReturnsService(client as PrismaService);
  }, 30000);
  afterAll(async () => {
    await client?.$disconnect();
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await admin.$disconnect();
  });
  beforeEach(async () => {
    await client.$executeRawUnsafe(`TRUNCATE ${tables.map((table) => `"${schema}"."${table}"`).join(',')}`);
    actorId = (await client.user.create({ data: { name: 'Owner', passwordHash: 'x', role: 'OWNER' } })).id;
    customerId = (await client.customer.create({ data: { name: 'Rahim', searchText: 'rahim' } })).id;
    const supplier = await client.supplier.create({ data: { name: 'Supplier', searchText: 'supplier' } });
    containerId = (await client.container.create({ data: { supplierId: supplier.id, containerNumber: 'C1', normalizedContainerNumber: 'C1', status: 'RECEIVED', searchText: 'c1' } })).id;
    const product = await client.product.create({ data: { itemCode: 'GAD-1', normalizedItemCode: 'GAD-1', name: 'Charger', searchText: 'gad-1' } });
    variantId = (await client.productVariant.create({ data: { productId: product.id, color: 'Black', variantKey: 'black', searchText: 'black' } })).id;
    await client.inventoryBatch.create({ data: { containerId, variantId, batchCode: randomUUID(), originalQuantity: 10, originalMeter: 0, availableQuantity: 10, availableMeter: 0, receivedAt: new Date('2026-09-01') } });
  });
  const sell = async (quantity = 3, unitPrice = 1000, received = 1000) => {
    const input: CreateSaleDto = { customerId, soldAt: new Date().toISOString(), discountAmount: 0, receivedAmount: received, lines: [{ variantId, quantity, unitPrice } as CreateSaleDto['lines'][number]] };
    const sale = await sales.create(input, actorId);
    const line = await client.saleLine.findFirstOrThrow({ where: { saleId: sale.id } });
    return { saleId: sale.id, lineId: line.id };
  };
  const stock = async () => (await client.inventoryBatch.aggregate({ where: { variantId }, _sum: { availableQuantity: true } }))._sum.availableQuantity;
  const due = async () => (await client.$transaction((tx) => readAccountTotals(tx, [customerId]))).get(customerId)!.totalDue;
  const request = (lineId: string, change: Partial<CreateSaleReturnRequest> = {}, quantity = 1, restock = true): CreateSaleReturnRequest => ({
    idempotencyKey: randomUUID(), reason: 'Wrong item', refundMode: 'DUE_THEN_CASH', expectedAmount: 1000 * quantity, lines: [{ saleLineId: lineId, quantity, restock }], ...change,
  });

  it('lowers the due first, puts stock back into the sold batch and blocks a later void', async () => {
    const { saleId, lineId } = await sell();
    expect(await stock()).toBe(7);
    expect(await due()).toBe(2000);
    const saved = await returns.create(saleId, request(lineId), actorId);
    expect(saved).toMatchObject({ totalAmount: 1000, dueReduced: 1000, cashRefunded: 0, refundMethod: null });
    expect(saved.returnNumber).toMatch(/^RET-\d{8}-000001$/);
    expect(await stock()).toBe(8);
    expect(await due()).toBe(1000);
    const invoice = await sales.details(saleId);
    expect(invoice).toMatchObject({ returnedAmount: 1000, refundedAmount: 0, dueAmount: 1000, paidAmount: 1000 });
    expect(invoice.lines[0].returnedQuantity).toBe(1);
    expect(invoice.returns).toHaveLength(1);
    expect(await client.stockMovement.count({ where: { type: 'SALE_RETURN', reference: saved.returnNumber } })).toBe(1);
    expect(await client.auditLog.count({ where: { action: 'SALE_RETURNED' } })).toBe(1);
    await expect(sales.void(saleId, 'Mistake', actorId)).rejects.toThrow(/returns and cannot be voided/);
  });

  it('refunds cash up to what was paid and shows it as Money Out in the Cashbook', async () => {
    const { saleId, lineId } = await sell(3, 1000, 3000);
    expect(await due()).toBe(0);
    const saved = await returns.create(saleId, request(lineId, { refundMode: 'CASH', refundMethod: 'MOBILE_BANKING' }, 2), actorId);
    expect(saved).toMatchObject({ totalAmount: 2000, dueReduced: 0, cashRefunded: 2000, refundMethod: 'MOBILE_BANKING' });
    expect(await due()).toBe(0);
    const page = await readFinance(client as PrismaService, { type: 'SALE_REFUND', status: 'active' });
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({ direction: 'OUT', type: 'SALE_REFUND', method: 'MOBILE_BANKING' });
    expect(Number(page.items[0].amount)).toBe(2000);
    expect(Number(page.summary.moneyOut)).toBe(2000);
  });

  it('keeps damaged items out of stock and settles the full invoice exactly', async () => {
    const { saleId, lineId } = await sell(3, 1000, 1000);
    await returns.create(saleId, request(lineId, {}, 1, false), actorId);
    expect(await stock()).toBe(7);
    await returns.create(saleId, request(lineId, { expectedAmount: 2000 }, 2), actorId);
    expect(await stock()).toBe(9);
    const sale = await client.sale.findUniqueOrThrow({ where: { id: saleId } });
    expect(Number(sale.returnedAmount)).toBe(3000);
    expect(Number(sale.refundedAmount)).toBe(1000);
    expect(await due()).toBe(0);
    await expect(returns.create(saleId, request(lineId), actorId)).rejects.toThrow(/more than was sold/);
  });

  it('rejects a changed amount, a too-large due-only return and an expired window', async () => {
    const { saleId, lineId } = await sell(3, 1000, 2500);
    await expect(returns.create(saleId, request(lineId, { expectedAmount: 999 }), actorId)).rejects.toThrow(/amount changed/);
    await expect(returns.create(saleId, request(lineId, { refundMode: 'DUE_ONLY', expectedAmount: 2000 }, 2), actorId)).rejects.toThrow(/worth more than the invoice due/);
    await client.storeSettings.upsert({ where: { id: 'default' }, create: { id: 'default', returnWindowDays: 1 }, update: { returnWindowDays: 1 } });
    await client.sale.update({ where: { id: saleId }, data: { soldAt: new Date(Date.now() - 3 * 86400000) } });
    await expect(returns.create(saleId, request(lineId), actorId)).rejects.toThrow(/within 1 day/);
    expect(await client.saleReturn.count()).toBe(0);
    expect(await stock()).toBe(7);
  });

  it('returns the saved return for an exact retry and refuses a changed one', async () => {
    const { saleId, lineId } = await sell();
    const first = request(lineId);
    const saved = await returns.create(saleId, first, actorId);
    const again = await returns.create(saleId, first, actorId);
    expect(again.id).toBe(saved.id);
    expect(await stock()).toBe(8);
    await expect(returns.create(saleId, { ...first, reason: 'Different' }, actorId)).rejects.toThrow(/different details/);
  });
});
