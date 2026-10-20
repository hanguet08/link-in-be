import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  DataSource,
  EntityManager,
  FindOptionsWhere,
  ILike,
  In,
  LessThan,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { paginate } from '../../common/dto/pagination.dto';
import { generateOrderCode } from '../../common/utils/random.util';
import { MenuService } from '../menu/menu.service';
import { PushPayload, PushService } from '../push/push.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { TablesService } from '../tables/tables.service';
import { CreateOrderDto, ListOrdersQueryDto } from './dto/order.dto';
import { OrderItemEntity } from './entities/order-item.entity';
import { OrderStatusHistoryEntity } from './entities/order-status-history.entity';
import {
  ACTIVE_ORDER_STATUSES,
  OrderEntity,
  OrderStatus,
} from './entities/order.entity';

/** Allowed status changes. Terminal states have no outgoing transitions. */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING]: [
    OrderStatus.CONFIRMED,
    OrderStatus.COMPLETED,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.CONFIRMED]: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.CANCELLED]: [],
};

const roundMoney = (n: number) => Math.round(n * 100) / 100;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(OrderEntity)
    private readonly orderRepository: Repository<OrderEntity>,
    private readonly tablesService: TablesService,
    private readonly menuService: MenuService,
    private readonly realtime: RealtimeGateway,
    private readonly pushService: PushService,
    private readonly config: ConfigService,
  ) {}

  // ---------- Customer (QR) flow ----------

  /**
   * Customer submits their cart. Prices are always taken from the database,
   * never from the client. Each "Gọi thêm món" is simply another order on
   * the same table.
   */
  async createFromCustomer(qrToken: string, dto: CreateOrderDto) {
    const table = await this.tablesService.findActiveByQrToken(qrToken);
    const menuItems = await this.menuService.findOrderableItems(
      table.restaurantId,
      dto.items.map((i) => i.menuItemId),
    );

    const items = dto.items.map((line) => {
      const menuItem = menuItems.get(line.menuItemId)!;
      return Object.assign(new OrderItemEntity(), {
        menuItemId: menuItem.id,
        itemName: menuItem.name,
        itemPrice: menuItem.price,
        quantity: line.quantity,
        note: line.note?.trim() || null,
        subtotal: roundMoney(menuItem.price * line.quantity),
      });
    });
    const subtotal = roundMoney(items.reduce((s, i) => s + i.subtotal, 0));

    const saved = await this.orderRepository.save(
      this.orderRepository.create({
        restaurantId: table.restaurantId,
        tableId: table.id,
        orderCode: generateOrderCode(),
        status: OrderStatus.PENDING,
        subtotal,
        discount: 0,
        total: subtotal,
        note: dto.note?.trim() || null,
        items,
        statusHistory: [{ status: OrderStatus.PENDING, createdById: null }],
      }),
    );

    const order = await this.loadForEvent(saved.id);
    this.realtime.emitOrderCreated(order);
    // Fire-and-forget: a slow push service must not delay the customer.
    this.pushService
      .sendToRestaurant(order.restaurantId, this.newOrderPush(order))
      .catch((err) => this.logger.error(`Push failed: ${String(err)}`));
    return order;
  }

  private newOrderPush(order: OrderEntity): PushPayload {
    return {
      type: 'order.created',
      title: `Đơn mới - ${order.table.name}`,
      body: order.items.map((i) => `${i.quantity} × ${i.itemName}`).join(', '),
      tag: `order-${order.id}`,
      data: {
        restaurantId: order.restaurantId,
        tableId: order.tableId,
        orderId: order.id,
        orderCode: order.orderCode,
      },
    };
  }

  /** Orders at this table that are still open (for the customer's screen). */
  async listActiveForTable(qrToken: string) {
    const table = await this.tablesService.findActiveByQrToken(qrToken);
    return this.orderRepository.find({
      where: { tableId: table.id, status: In(ACTIVE_ORDER_STATUSES) },
      relations: { items: true },
      order: { createdAt: 'DESC', items: { id: 'ASC' } },
    });
  }

  async findForTable(qrToken: string, orderCode: string) {
    const table = await this.tablesService.findActiveByQrToken(qrToken);
    const order = await this.orderRepository.findOne({
      where: { tableId: table.id, orderCode },
      relations: { items: true },
      order: { items: { id: 'ASC' } },
    });
    if (!order) throw new NotFoundException('Không tìm thấy order');
    return order;
  }

  // ---------- Staff flow ----------

  async list(restaurantId: number, query: ListOrdersQueryDto) {
    const where: FindOptionsWhere<OrderEntity> = { restaurantId };
    if (query.status?.length) where.status = In(query.status);
    if (query.tableId) where.tableId = query.tableId;
    if (query.q) where.orderCode = ILike(`%${query.q}%`);
    if (query.from && query.to) {
      where.createdAt = Between(new Date(query.from), new Date(query.to));
    } else if (query.from) {
      where.createdAt = MoreThanOrEqual(new Date(query.from));
    } else if (query.to) {
      where.createdAt = LessThan(new Date(query.to));
    }

    const [orders, total] = await this.orderRepository.findAndCount({
      where,
      relations: { table: true, items: true },
      order: { createdAt: 'DESC', items: { id: 'ASC' } },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
    return paginate(orders, total, query);
  }

  async findOne(restaurantId: number, orderId: number) {
    const order = await this.orderRepository.findOne({
      where: { id: orderId, restaurantId },
      relations: {
        table: true,
        items: true,
        statusHistory: { createdBy: true },
      },
      order: { items: { id: 'ASC' }, statusHistory: { createdAt: 'ASC' } },
    });
    if (!order) throw new NotFoundException('Không tìm thấy order');
    return order;
  }

  async updateStatus(
    restaurantId: number,
    orderId: number,
    status: OrderStatus,
    userId: number | null,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(OrderEntity, {
        where: { id: orderId, restaurantId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) throw new NotFoundException('Không tìm thấy order');
      if (order.status === status) return; // idempotent "Đã nhận" double-tap
      if (!TRANSITIONS[order.status].includes(status)) {
        throw new BadRequestException(
          `Không thể chuyển order từ ${order.status} sang ${status}`,
        );
      }
      await this.applyStatus(manager, order, status, userId);
    });

    const order = await this.loadForEvent(orderId);
    this.realtime.emitOrderUpdated(order);
    return order;
  }

  /**
   * Move orders to COMPLETED without staff action ("COMPLETED (auto)").
   * Returns the number of orders completed.
   */
  async autoComplete(where: FindOptionsWhere<OrderEntity>[]) {
    const ids = (
      await this.orderRepository.find({ select: { id: true }, where })
    ).map((o) => o.id);
    if (!ids.length) return 0;

    await this.dataSource.transaction(async (manager) => {
      const orders = await manager.find(OrderEntity, {
        where: { id: In(ids), status: In(ACTIVE_ORDER_STATUSES) },
        lock: { mode: 'pessimistic_write' },
      });
      for (const order of orders) {
        await this.applyStatus(manager, order, OrderStatus.COMPLETED, null);
      }
    });

    for (const id of ids) {
      this.realtime.emitOrderUpdated(await this.loadForEvent(id));
    }
    this.logger.log(`Auto-completed ${ids.length} order(s)`);
    return ids.length;
  }

  private async applyStatus(
    manager: EntityManager,
    order: OrderEntity,
    status: OrderStatus,
    userId: number | null,
  ) {
    const now = new Date();
    order.status = status;
    if (status === OrderStatus.CONFIRMED) order.confirmedAt = now;
    if (status === OrderStatus.COMPLETED) order.completedAt = now;
    await manager.save(order);
    await manager.insert(OrderStatusHistoryEntity, {
      orderId: order.id,
      status,
      createdById: userId,
    });
  }

  private loadForEvent(orderId: number) {
    return this.orderRepository.findOneOrFail({
      where: { id: orderId },
      relations: { table: true, items: true },
      order: { items: { id: 'ASC' } },
    });
  }

  autoCompleteMinutes(): number {
    return Number(this.config.get('ORDER_AUTO_COMPLETE_MINUTES', 120));
  }
}
