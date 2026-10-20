import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { MenuService } from '../menu/menu.service';
import { CreateOrderDto } from '../orders/dto/order.dto';
import { OrdersService } from '../orders/orders.service';
import { TablesService } from '../tables/tables.service';

/**
 * Customer API — no login. The table's QR token in the URL identifies
 * both the restaurant and the table.
 *
 * Rate limited per IP: THROTTLE_LIMIT_PER_MINUTE for reads, 10/min for orders.
 */
@ApiTags('Public (customer QR)')
@UseGuards(ThrottlerGuard)
@Controller('public/tables/:qrToken')
export class PublicController {
  constructor(
    private readonly tablesService: TablesService,
    private readonly menuService: MenuService,
    private readonly ordersService: OrdersService,
  ) {}

  /** 1.1 → 1.2: scan QR, open menu. */
  @Get('menu')
  async menu(@Param('qrToken') qrToken: string) {
    const table = await this.tablesService.findActiveByQrToken(qrToken);
    const { restaurant } = table;
    return {
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        logoUrl: restaurant.logoUrl,
        phone: restaurant.phone,
        address: restaurant.address,
      },
      table: { id: table.id, name: table.name },
      categories: await this.menuService.getPublicMenu(restaurant.id),
    };
  }

  /** 1.4 / 1.5: send order (also used for "Gọi thêm món"). */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('orders')
  createOrder(@Param('qrToken') qrToken: string, @Body() dto: CreateOrderDto) {
    return this.ordersService.createFromCustomer(qrToken, dto);
  }

  /** Open orders at this table. */
  @Get('orders')
  listOrders(@Param('qrToken') qrToken: string) {
    return this.ordersService.listActiveForTable(qrToken);
  }

  @Get('orders/:orderCode')
  findOrder(
    @Param('qrToken') qrToken: string,
    @Param('orderCode') orderCode: string,
  ) {
    return this.ordersService.findForTable(qrToken, orderCode);
  }
}
