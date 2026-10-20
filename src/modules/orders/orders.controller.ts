import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RestaurantAuth } from '../restaurants/decorators/restaurant-auth.decorator';
import { ListOrdersQueryDto, UpdateOrderStatusDto } from './dto/order.dto';
import { OrdersService } from './orders.service';

@ApiTags('Orders (staff)')
@Controller('restaurants/:restaurantId/orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  /**
   * New orders:   ?status=PENDING
   * In progress:  ?status=PENDING,CONFIRMED
   * Table history: ?tableId=3
   */
  @RestaurantAuth()
  @Get()
  list(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Query() query: ListOrdersQueryDto,
  ) {
    return this.ordersService.list(restaurantId, query);
  }

  @RestaurantAuth()
  @Get(':orderId')
  findOne(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('orderId', ParseIntPipe) orderId: number,
  ) {
    return this.ordersService.findOne(restaurantId, orderId);
  }

  /** "Đã nhận" → CONFIRMED, "Đã phục vụ" → COMPLETED, or CANCELLED. */
  @RestaurantAuth()
  @Patch(':orderId/status')
  updateStatus(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('orderId', ParseIntPipe) orderId: number,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(
      restaurantId,
      orderId,
      dto.status,
      user.id,
    );
  }
}
