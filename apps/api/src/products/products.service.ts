import { Inject, Injectable } from '@nestjs/common';
import type { ProductSearchResult } from '@versity/contracts';
import { normalizeText } from '../common/normalize.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ProductsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async search(search = ''): Promise<ProductSearchResult[]> {
    const term = normalizeText(search);
    const products = await this.prisma.product.findMany({
      where: term
        ? {
            archivedAt: null,
            OR: [
              { itemCode: { contains: term, mode: 'insensitive' } },
              { name: { contains: term, mode: 'insensitive' } },
              { category: { contains: term, mode: 'insensitive' } },
              { description: { contains: term, mode: 'insensitive' } },
              { searchText: { contains: term, mode: 'insensitive' } },
              {
                variants: {
                  some: {
                    OR: [
                      { color: { contains: term, mode: 'insensitive' } },
                      { searchText: { contains: term, mode: 'insensitive' } },
                      {
                        batches: {
                          some: {
                            container: {
                              containerNumber: {
                                contains: term,
                                mode: 'insensitive',
                              },
                            },
                          },
                        },
                      },
                    ],
                  },
                },
              },
            ],
          }
        : { archivedAt: null },
      select: {
        id: true,
        itemCode: true,
        name: true,
        description: true,
        category: true,
        defaultPrice: true,
        variants: {
          where: { archivedAt: null },
          select: {
            id: true,
            color: true,
            batches: {
              where: { container: { archivedAt: null } },
              select: { availableQuantity: true, availableMeter: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { itemCode: 'asc' },
      take: 30,
    });

    return products.flatMap((product) =>
      product.variants.map((variant) => ({
        productId: product.id,
        variantId: variant.id,
        itemCode: product.itemCode,
        name: product.name,
        description: product.description,
        category: product.category,
        defaultPrice: product.defaultPrice === null ? null : Number(product.defaultPrice),
        color: variant.color,
        availableQuantity: variant.batches.reduce(
          (sum, batch) => sum + batch.availableQuantity,
          0,
        ),
        availableMeter: Number(
          variant.batches
            .reduce((sum, batch) => sum + Number(batch.availableMeter), 0)
            .toFixed(2),
        ),
      })),
    );
  }
}
