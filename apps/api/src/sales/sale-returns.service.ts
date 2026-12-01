import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { saleReturnAmount, saleReturnSettlement, type CreateSaleReturnRequest, type SaleReturnRefundMode, type SaleReturnSummary } from '@versity/contracts';
import { appendActivity } from '../activity/activity-write.js';
import { normalizeText } from '../common/normalize.js';
import { isAccountingWriteConflict, lockCustomerAccount } from '../customers/payment-accounting.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const MODES: SaleReturnRefundMode[] = ['DUE_THEN_CASH', 'CASH', 'DUE_ONLY'];
const METHODS = ['CASH', 'BANK', 'MOBILE_BANKING', 'OTHER'] as const;
const DAY = 24 * 60 * 60 * 1000;
const returnInclude = { lines: { include: { saleLine: true } } } satisfies Prisma.SaleReturnInclude;
type SavedReturn = Prisma.SaleReturnGetPayload<{ include: typeof returnInclude }>;

export function presentSaleReturn(row: SavedReturn, creatorName: string | null = null): SaleReturnSummary {
  return {
    id: row.id, returnNumber: row.returnNumber, returnedAt: row.returnedAt.toISOString(),
    totalAmount: Number(row.totalAmount), dueReduced: Number(row.dueReduced), cashRefunded: Number(row.cashRefunded),
    refundMode: row.refundMode as SaleReturnRefundMode, refundMethod: row.refundMethod, reason: row.reason, creatorName,
    lines: row.lines.map((line) => ({
      saleLineId: line.saleLineId,
      itemName: line.saleLine.itemNameSnapshot || line.saleLine.itemCodeSnapshot || 'Item',
      quantity: line.quantity, amount: Number(line.amount), restocked: line.restocked,
    })),
  };
}

@Injectable()
export class SaleReturnsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(saleId: string): Promise<SaleReturnSummary[]> {
    const rows = await this.prisma.saleReturn.findMany({ where: { saleId }, include: returnInclude, orderBy: [{ returnedAt: 'asc' }, { id: 'asc' }] });
    const users = await this.prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.createdBy))] } }, select: { id: true, name: true } });
    return rows.map((row) => presentSaleReturn(row, users.find((u) => u.id === row.createdBy)?.name ?? null));
  }

  async create(saleId: string, input: CreateSaleReturnRequest, actorId: string): Promise<SaleReturnSummary> {
    const reason = normalizeText(input.reason);
    if (!reason || reason.length < 2) throw new BadRequestException('Add a reason for this return.');
    if (reason.length > 2000) throw new BadRequestException('Reason supports up to 2,000 characters.');
    if (!MODES.includes(input.refundMode)) throw new BadRequestException('Choose how to settle the return.');
    const method = input.refundMethod ?? 'CASH';
    if (!METHODS.includes(method)) throw new BadRequestException('Choose a valid refund method.');
    if (!input.idempotencyKey || input.idempotencyKey.length > 120) throw new BadRequestException('Please retry this return.');
    if (!Array.isArray(input.lines) || !input.lines.length) throw new BadRequestException('Choose at least one item to return.');
    const seen = new Set<string>();
    for (const line of input.lines) {
      if (seen.has(line.saleLineId)) throw new BadRequestException('Choose each item only once.');
      seen.add(line.saleLineId);
      if (!Number.isInteger(line.quantity) || line.quantity < 1) throw new BadRequestException('Return quantities must be whole numbers.');
    }
    const requestHash = createHash('sha256').update(JSON.stringify({
      saleId, actorId, reason, mode: input.refundMode, method, expected: input.expectedAmount,
      lines: [...input.lines].sort((a, b) => a.saleLineId.localeCompare(b.saleLineId)).map((l) => [l.saleLineId, l.quantity, !!l.restock]),
    })).digest('hex');
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          const identity = await tx.sale.findUnique({ where: { id: saleId }, select: { customerId: true } });
          if (!identity) throw new NotFoundException('Sale not found.');
          // Same lock as payments and voids, so due cannot change under this return.
          await lockCustomerAccount(tx, identity.customerId);
          await tx.$queryRaw`SELECT id FROM "Sale" WHERE id = ${saleId} FOR UPDATE`;
          const prior = await tx.saleReturn.findUnique({ where: { idempotencyKey: input.idempotencyKey }, include: returnInclude });
          if (prior) {
            if (prior.saleId !== saleId || prior.createdBy !== actorId || prior.requestHash !== requestHash)
              throw new ConflictException('This return was already submitted with different details.');
            return presentSaleReturn(prior);
          }
          const sale = await tx.sale.findUnique({
            where: { id: saleId },
            include: { lines: { include: { batchAllocations: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }, returnLines: { include: { allocations: true } } } } },
          });
          if (!sale) throw new NotFoundException('Sale not found.');
          if (sale.status !== 'COMPLETED') throw new ConflictException('Only completed invoices can take a return.');
          const settings = await tx.storeSettings.findUnique({ where: { id: 'default' }, select: { returnWindowDays: true } });
          const window = settings?.returnWindowDays;
          if (window != null && Date.now() - sale.soldAt.getTime() > window * DAY)
            throw new ConflictException(`Returns are allowed within ${window} ${window === 1 ? 'day' : 'days'} of the sale.`);
          for (const line of input.lines) {
            const saleLine = sale.lines.find((l) => l.id === line.saleLineId);
            if (!saleLine) throw new BadRequestException('An item is not on this invoice. Refresh and try again.');
            if (saleLine.mode !== 'BY_UNIT') throw new BadRequestException('Meter items cannot be returned from here.');
          }
          const states = sale.lines.map((line) => ({
            lineTotal: Number(line.lineTotal), quantity: line.quantity,
            returnedBefore: line.returnLines.reduce((sum, r) => sum + r.quantity, 0),
            returningNow: input.lines.find((l) => l.saleLineId === line.id)?.quantity ?? 0,
          }));
          let value: ReturnType<typeof saleReturnAmount>;
          try { value = saleReturnAmount(states, Number(sale.totalAmount)); }
          catch (error) { throw new BadRequestException(error instanceof Error ? error.message : 'Check the return quantities.'); }
          if (Math.round(value.amount * 100) !== Math.round(Number(input.expectedAmount) * 100))
            throw new ConflictException('The return amount changed. Refresh and review the return again.');
          const net = sale.totalAmount.minus(sale.returnedAmount);
          const paidNet = sale.paidAmount.minus(sale.refundedAmount);
          let split: ReturnType<typeof saleReturnSettlement>;
          try { split = saleReturnSettlement(input.refundMode, value.amount, Number(net.minus(paidNet)), Number(paidNet)); }
          catch (error) { throw new BadRequestException(error instanceof Error ? error.message : 'Choose how to settle the return.'); }
          const sequence = await tx.$queryRaw<{ value: bigint }[]>`SELECT nextval('sale_return_sequence') AS value`;
          const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).replaceAll('-', '');
          const returnNumber = `RET-${day}-${sequence[0].value.toString().padStart(6, '0')}`;
          const saved = await tx.saleReturn.create({
            data: {
              returnNumber, saleId, customerId: sale.customerId, totalAmount: value.amount,
              dueReduced: split.dueReduced, cashRefunded: split.cashRefunded, refundMode: input.refundMode,
              refundMethod: split.cashRefunded > 0 ? method : null, reason, returnedAt: new Date(),
              createdBy: actorId, idempotencyKey: input.idempotencyKey, requestHash,
            },
          });
          for (const line of input.lines) {
            const saleLine = sale.lines.find((l) => l.id === line.saleLineId)!;
            const index = sale.lines.indexOf(saleLine);
            const returnLine = await tx.saleReturnLine.create({ data: { returnId: saved.id, saleLineId: saleLine.id, quantity: line.quantity, amount: value.lines[index], restocked: !!line.restock } });
            if (!line.restock) continue;
            // Put stock back into the batches this line was sold from, most recent allocation first.
            let left = line.quantity;
            for (const allocation of saleLine.batchAllocations) {
              if (left === 0) break;
              const back = saleLine.returnLines.flatMap((r) => r.allocations).filter((a) => a.batchId === allocation.batchId).reduce((sum, a) => sum + a.quantity, 0);
              const room = allocation.quantity - back;
              if (room <= 0) continue;
              const qty = Math.min(room, left);
              await tx.saleReturnAllocation.create({ data: { returnLineId: returnLine.id, batchId: allocation.batchId, quantity: qty } });
              await tx.inventoryBatch.update({ where: { id: allocation.batchId }, data: { availableQuantity: { increment: qty } } });
              await tx.stockMovement.create({ data: { type: 'SALE_RETURN', variantId: saleLine.variantId, batchId: allocation.batchId, reference: returnNumber, quantityChange: qty, meterChange: 0, reason, actorId } });
              left -= qty;
            }
            if (left > 0) throw new ConflictException('The original stock batches for this item could not be found.');
          }
          // Compare-and-update: the row lock should already prevent changes, this proves it.
          const updated = await tx.sale.updateMany({
            where: { id: saleId, status: 'COMPLETED', returnedAmount: sale.returnedAmount, refundedAmount: sale.refundedAmount, paidAmount: sale.paidAmount },
            data: { returnedAmount: { increment: value.amount }, refundedAmount: { increment: split.cashRefunded } },
          });
          if (updated.count !== 1) throw new ConflictException('The invoice changed. Refresh and review the return again.');
          await appendActivity(tx, {
            action: 'SALE_RETURNED', entityType: 'Sale', entityId: saleId, actorId, reason,
            metadata: { reference: sale.invoiceNumber, returnNumber, label: sale.customerNameSnapshot ?? '', totalAmount: String(value.amount), cashRefunded: String(split.cashRefunded), dueReduced: String(split.dueReduced) },
          });
          const full = await tx.saleReturn.findUniqueOrThrow({ where: { id: saved.id }, include: returnInclude });
          const actor = await tx.user.findUnique({ where: { id: actorId }, select: { name: true } });
          return presentSaleReturn(full, actor?.name ?? null);
        }, { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 20000 });
      } catch (error) {
        const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : undefined;
        if ((isAccountingWriteConflict(error) || code === 'P2002') && attempt < 2) continue;
        throw error;
      }
    }
    throw new ConflictException('The return could not be saved. Please try again.');
  }
}
