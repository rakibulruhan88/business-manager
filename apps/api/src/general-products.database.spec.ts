import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from './prisma/prisma.service.js';
import { PurchasesService } from './purchases/purchases.service.js';
import { ReceivePurchaseDto } from './purchases/dto/receive-purchase.dto.js';
import { InventoryService } from './inventory/inventory.service.js';
import { ProductsService } from './products/products.service.js';

it('receives ordinary unit products, calculates purchase cost, reuses SKU, and searches category', async () => {
  const db = new PrismaService(new ConfigService());
  const purchases = new PurchasesService(db);
  const tag = `GENERAL-${randomUUID()}`;
  let supplierId: string | undefined;
  try {
    supplierId = (await db.supplier.create({ data: { name: tag } })).id;
    const input = {
      purchaseNumber: `${tag}-1`, containerNumber: `${tag}-C1`, supplierId,
      purchasedAt: new Date().toISOString(),
      items: [{ itemCode: tag, name: 'USB-C Charger', category: tag, defaultPrice: 1200, colors: [{ color: 'Standard', quantity: 10, unitCost: 800 }] }],
    };
    expect(await validate(plainToInstance(ReceivePurchaseDto, input), { whitelist: true, forbidNonWhitelisted: true })).toEqual([]);
    const first = await purchases.receive(input);
    expect(first.totalQuantity).toBe(10);
    const purchase = await db.purchase.findUniqueOrThrow({ where: { id: first.id }, include: { lines: true } });
    expect(Number(purchase.totalAmount)).toBe(8000);
    expect(Number(purchase.lines[0].lineTotal)).toBe(8000);
    expect(Number(purchase.lines[0].unitCost)).toBe(800);
    expect(Number(purchase.lines[0].totalMeter)).toBe(0);
    await purchases.receive({ ...input, purchaseNumber: `${tag}-2`, containerNumber: `${tag}-C2`, items: [{ ...input.items[0], colors: [{ color: 'Standard', quantity: 5, unitCost: 750 }] }] });
    const stock = await new InventoryService(db).items(tag);
    expect(stock).toHaveLength(1);
    expect(stock[0]).toMatchObject({ name: 'USB-C Charger', category: tag, defaultPrice: 1200, totalQuantity: 15, totalMeters: 0, colorCount: 1, containerCount: 2 });
    const search = await new ProductsService(db).search(tag);
    expect(search).toHaveLength(1);
    expect(search[0]).toMatchObject({ name: 'USB-C Charger', availableQuantity: 15, availableMeter: 0, defaultPrice: 1200 });
    const invalid = plainToInstance(ReceivePurchaseDto, { ...input, items: [{ ...input.items[0], colors: [{ color: 'Standard', quantity: 1.5, unitCost: -10 }] }] });
    expect((await validate(invalid, { whitelist: true, forbidNonWhitelisted: true })).length).toBeGreaterThan(0);
  } finally {
    if (supplierId) {
      const receipts = await db.purchase.findMany({ where: { supplierId } });
      for (const receipt of receipts) {
        await db.stockMovement.deleteMany({ where: { batch: { containerId: receipt.containerId } } });
        await db.purchaseLine.deleteMany({ where: { purchaseId: receipt.id } });
        await db.inventoryBatch.deleteMany({ where: { containerId: receipt.containerId } });
        await db.purchase.delete({ where: { id: receipt.id } });
        await db.container.delete({ where: { id: receipt.containerId } });
      }
      await db.productVariant.deleteMany({ where: { product: { itemCode: tag } } });
      await db.product.deleteMany({ where: { itemCode: tag } });
      await db.supplier.delete({ where: { id: supplierId } });
      await db.auditLog.deleteMany({ where: { OR: [{ metadata: { path: ['reference'], equals: `${tag}-1` } }, { metadata: { path: ['reference'], equals: `${tag}-2` } }, { metadata: { path: ['reference'], equals: tag } }, { metadata: { path: ['label'], string_starts_with: tag } }] } });
    }
    await db.$disconnect();
  }
}, 30000);
