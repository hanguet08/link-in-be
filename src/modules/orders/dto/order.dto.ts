import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { OrderStatus } from '../entities/order.entity';

export class CreateOrderItemDto {
  @IsInt()
  menuItemId: number;

  @IsInt()
  @Min(1)
  @Max(99)
  quantity: number;

  /** e.g. "Ít cay", "Không hành" */
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class CreateOrderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items: CreateOrderItemDto[];

  /** "Ghi chú cho quán" */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export const STAFF_SETTABLE_STATUSES = [
  OrderStatus.CONFIRMED,
  OrderStatus.COMPLETED,
  OrderStatus.CANCELLED,
] as const;

export class UpdateOrderStatusDto {
  @IsIn(STAFF_SETTABLE_STATUSES)
  status: (typeof STAFF_SETTABLE_STATUSES)[number];
}

export class ListOrdersQueryDto extends PaginationQueryDto {
  /** One or more statuses, comma separated: ?status=PENDING,CONFIRMED */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? value.map(String) : String(value).split(','),
  )
  @IsEnum(OrderStatus, { each: true })
  status?: OrderStatus[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  tableId?: number;

  /** ISO date/time, inclusive. */
  @IsOptional()
  @IsDateString()
  from?: string;

  /** ISO date/time, exclusive. */
  @IsOptional()
  @IsDateString()
  to?: string;

  /** Search by order code. */
  @IsOptional()
  @IsString()
  q?: string;
}
