import type {
  UpdateProductRequest,
  UpdateVariantRequest,
} from '@versity/contracts';
import { IsOptional, IsString, MinLength, IsNumber, Min, Max } from 'class-validator';

export class UpdateProductDto implements UpdateProductRequest {
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(999999999999.99) defaultPrice?: number;
  @IsString()
  @MinLength(1)
  itemCode: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional() @IsString() description?: string;
}

export class UpdateVariantDto implements UpdateVariantRequest {
  @IsString()
  @MinLength(1)
  color: string;
}
