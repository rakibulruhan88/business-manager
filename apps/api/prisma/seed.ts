import { config } from 'dotenv';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { PurchasesService } from '../src/purchases/purchases.service.js';
import { SalesService } from '../src/sales/sales.service.js';
import { normalizeCustomerPhone } from '@versity/contracts';
import { requireVersityDatabase } from '../src/prisma/database-safety.js';

config({ path: '../../.env', quiet: true });
requireVersityDatabase(process.env.DATABASE_URL);
const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
try {
  const db = app.get(PrismaService);
  const purchases = app.get(PurchasesService);
  const sales = app.get(SalesService);
  const owner = await db.user.findFirstOrThrow({ where: { role: 'OWNER', isActive: true } });
  await db.storeSettings.upsert({ where: { id: 'default' }, create: { storeName: 'Versity Business Management', invoicePrefix: 'VB-', lowStockQuantityThreshold: 5, lowStockMeterThreshold: 0 }, update: {} });
  const catalog = [
    { itemCode: 'GAD-101', name: 'Wireless Mouse', category: 'Gadgets', defaultPrice: 650, cost: 420, variants: ['Black', 'White'], quantity: 30 },
    { itemCode: 'GAD-102', name: 'USB-C Fast Charger', category: 'Gadgets', defaultPrice: 1200, cost: 800, variants: ['Standard'], quantity: 25 },
    { itemCode: 'GAD-103', name: 'Bluetooth Headphones', category: 'Gadgets', defaultPrice: 2200, cost: 1450, variants: ['Black', 'Blue'], quantity: 15 },
    { itemCode: 'CLO-201', name: 'Cotton T-Shirt', category: 'Clothing', defaultPrice: 550, cost: 320, variants: ['Black / M', 'Black / L', 'White / M'], quantity: 20 },
    { itemCode: 'CLO-202', name: 'Denim Jeans', category: 'Clothing', defaultPrice: 1800, cost: 1200, variants: ['Blue / 30', 'Blue / 32'], quantity: 12 },
    { itemCode: 'STA-301', name: 'A5 Notebook', category: 'Stationery', defaultPrice: 150, cost: 85, variants: ['Standard'], quantity: 60 },
    { itemCode: 'STA-302', name: 'Ballpoint Pen', category: 'Stationery', defaultPrice: 20, cost: 10, variants: ['Blue', 'Black'], quantity: 100 },
    { itemCode: 'HOM-401', name: 'Stainless Steel Water Bottle', category: 'Home & Lifestyle', defaultPrice: 750, cost: 470, variants: ['Silver', 'Black'], quantity: 18 },
  ];
  for (const [index, category] of ['Gadgets', 'Clothing', 'Stationery', 'Home & Lifestyle'].entries()) {
    const purchaseNumber = `DEMO-PUR-${index + 1}`;
    if (await db.purchase.findUnique({ where: { purchaseNumber } })) continue;
    await purchases.receive({
      purchaseNumber, containerNumber: `DEMO-CN-${index + 1}`,
      purchasedAt: new Date('2026-10-19T06:00:00Z').toISOString(),
      supplier: { name: ['TechSource Bangladesh', 'Urban Clothing Supply', 'Campus Stationery Wholesale', 'Everyday Essentials Supply'][index], phone: `0171100000${index + 1}`, address: 'Dhaka, Bangladesh' },
      notes: 'University demo stock. Fictional products and supplier.',
      items: catalog.filter(p => p.category === category).map(p => ({
        itemCode: p.itemCode, name: p.name, category: p.category, defaultPrice: p.defaultPrice,
        description: `${p.name} — demo catalog`,
        colors: p.variants.map(color => ({ color, quantity: p.quantity, totalMeter: 0, unitCost: p.cost })),
      })),
    }, owner.id);
  }
  for (const [id, name, phone] of [
    ['demo-customer-1', 'Campus Tech Club', '01712000001'],
    ['demo-customer-2', 'Nadia Rahman', '01812000002'],
    ['demo-customer-3', 'University Book Corner', '01912000003'],
  ]) await db.customer.upsert({ where: { id }, create: { id, name, phone, normalizedPhone: normalizeCustomerPhone(phone), address: 'Dhaka, Bangladesh', searchText: `${name} ${phone}` }, update: {} });
  for (const demo of [
    { key: 'DEMO-SALE-1', customerId: 'demo-customer-1', code: 'GAD-101', variant: 'Black', quantity: 2, price: 650, received: 1000 },
    { key: 'DEMO-SALE-2', customerId: 'demo-customer-2', code: 'CLO-201', variant: 'Black / M', quantity: 3, price: 550, received: 1650 },
  ]) {
    if (await db.sale.findFirst({ where: { notes: demo.key } })) continue;
    const variant = await db.productVariant.findFirstOrThrow({ where: { color: demo.variant, product: { itemCode: demo.code } } });
    await sales.create({ customerId: demo.customerId, soldAt: '2026-10-21T06:00:00Z', discountAmount: 0, receivedAmount: demo.received, paymentMethod: 'CASH', notes: demo.key, lines: [{ variantId: variant.id, mode: 'BY_UNIT', quantity: demo.quantity, unitPrice: demo.price }] }, owner.id);
  }
  console.log(`Demo ready: ${await db.product.count()} products, ${await db.productVariant.count()} variants, ${await db.supplier.count()} suppliers, ${await db.customer.count()} customers. Existing records were kept.`);
} finally {
  await app.close();
}
