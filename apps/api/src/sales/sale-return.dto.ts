import type { CreateSaleReturnRequest, SaleReturnPaymentMethod, SaleReturnRefundMode } from '@versity/contracts';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

class SaleReturnLineDto {
  @IsString() @MinLength(1) @MaxLength(100) saleLineId: string;
  @IsInt() @Min(1) @Max(2147483647) quantity: number;
  @IsBoolean() restock: boolean;
}
export class SaleReturnDto implements CreateSaleReturnRequest {
  @IsString() @MinLength(8) @MaxLength(120) idempotencyKey: string;
  @IsString() @MaxLength(2000) reason: string;
  @IsIn(['DUE_THEN_CASH', 'CASH', 'DUE_ONLY']) refundMode: SaleReturnRefundMode;
  @IsOptional() @IsIn(['CASH', 'BANK', 'MOBILE_BANKING', 'OTHER']) refundMethod?: SaleReturnPaymentMethod;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(999999999999.99) expectedAmount: number;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => SaleReturnLineDto) lines: SaleReturnLineDto[];
}
