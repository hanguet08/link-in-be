import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { In, LessThan } from 'typeorm';
import { ACTIVE_ORDER_STATUSES, OrderStatus } from './entities/order.entity';
import { OrdersService } from './orders.service';

@Injectable()
export class OrdersScheduler {
  constructor(private readonly ordersService: OrdersService) {}

  /**
   * "Tự ẩn / Lưu lịch sử sau khi phục vụ": a CONFIRMED order is completed
   * ORDER_AUTO_COMPLETE_MINUTES after staff accepted it (0 = disabled).
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async completeServedOrders() {
    const minutes = this.ordersService.autoCompleteMinutes();
    if (minutes <= 0) return;
    await this.ordersService.autoComplete([
      {
        status: OrderStatus.CONFIRMED,
        confirmedAt: LessThan(new Date(Date.now() - minutes * 60_000)),
      },
    ]);
  }

  /**
   * "...hoặc cuối ngày": at 04:00 (Vietnam time), close every order that has
   * been open for over 4 hours, i.e. anything left over from the previous day.
   */
  @Cron('0 0 4 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async completeEndOfDay() {
    await this.ordersService.autoComplete([
      {
        status: In(ACTIVE_ORDER_STATUSES),
        createdAt: LessThan(new Date(Date.now() - 4 * 3_600_000)),
      },
    ]);
  }
}
