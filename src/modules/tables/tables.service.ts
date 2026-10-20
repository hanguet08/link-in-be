import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as QRCode from 'qrcode';
import { In, Repository } from 'typeorm';
import { generateQrToken } from '../../common/utils/random.util';
import {
  ACTIVE_ORDER_STATUSES,
  OrderEntity,
  OrderStatus,
} from '../orders/entities/order.entity';
import { RestaurantStatus } from '../restaurants/entities/restaurant.entity';
import { CreateTableDto, UpdateTableDto } from './dto/table.dto';
import { TableEntity, TableStatus } from './entities/table.entity';

/** Derived state shown on the table board ("Sơ đồ bàn"). */
export enum TableBoardState {
  EMPTY = 'EMPTY', // Trống
  NEW_ORDER = 'NEW_ORDER', // Có order mới
  SERVING = 'SERVING', // Đang phục vụ
}

@Injectable()
export class TablesService {
  constructor(
    @InjectRepository(TableEntity)
    private readonly tableRepository: Repository<TableEntity>,
    @InjectRepository(OrderEntity)
    private readonly orderRepository: Repository<OrderEntity>,
    private readonly config: ConfigService,
  ) {}

  list(restaurantId: number) {
    return this.tableRepository.find({
      where: { restaurantId },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  create(restaurantId: number, dto: CreateTableDto) {
    return this.tableRepository.save(
      this.tableRepository.create({
        ...dto,
        restaurantId,
        qrToken: generateQrToken(),
      }),
    );
  }

  async findOne(restaurantId: number, tableId: number) {
    const table = await this.tableRepository.findOneBy({
      id: tableId,
      restaurantId,
    });
    if (!table) throw new NotFoundException('Không tìm thấy bàn');
    return table;
  }

  async update(restaurantId: number, tableId: number, dto: UpdateTableDto) {
    const table = await this.findOne(restaurantId, tableId);
    Object.assign(table, dto);
    return this.tableRepository.save(table);
  }

  async remove(restaurantId: number, tableId: number) {
    const table = await this.findOne(restaurantId, tableId);
    if (await this.orderRepository.existsBy({ tableId })) {
      throw new ConflictException(
        'Bàn đã có lịch sử order, hãy chuyển trạng thái INACTIVE thay vì xoá',
      );
    }
    await this.tableRepository.delete(table.id);
    return { success: true };
  }

  /** Issue a new token; the old printed QR stops working. */
  async regenerateQrToken(restaurantId: number, tableId: number) {
    const table = await this.findOne(restaurantId, tableId);
    table.qrToken = generateQrToken();
    return this.tableRepository.save(table);
  }

  buildOrderUrl(qrToken: string): string {
    const base = this.config
      .get<string>('CLIENT_ORDER_URL', 'http://localhost:5173/order')
      .replace(/\/+$/, '');
    return `${base}/${qrToken}`;
  }

  async getQr(restaurantId: number, tableId: number) {
    const table = await this.findOne(restaurantId, tableId);
    return { table, url: this.buildOrderUrl(table.qrToken) };
  }

  async getQrPng(restaurantId: number, tableId: number): Promise<Buffer> {
    const { url } = await this.getQr(restaurantId, tableId);
    return QRCode.toBuffer(url, { type: 'png', width: 600, margin: 2 });
  }

  /** Used by the public (customer) API. */
  async findActiveByQrToken(qrToken: string) {
    const table = await this.tableRepository.findOne({
      where: {
        qrToken,
        status: TableStatus.ACTIVE,
        restaurant: { status: RestaurantStatus.ACTIVE },
      },
      relations: { restaurant: true },
    });
    if (!table) {
      throw new NotFoundException(
        'Mã QR không hợp lệ hoặc bàn đã ngừng phục vụ',
      );
    }
    return table;
  }

  /** Table board: every table with its derived state and active-order counts. */
  async overview(restaurantId: number) {
    const tables = await this.list(restaurantId);
    const stats = await this.orderRepository
      .createQueryBuilder('o')
      .select('o.table_id', 'tableId')
      .addSelect(`COUNT(*) FILTER (WHERE o.status = :pending)`, 'pendingCount')
      .addSelect(
        `COUNT(*) FILTER (WHERE o.status = :confirmed)`,
        'confirmedCount',
      )
      .addSelect('COALESCE(SUM(o.total), 0)', 'activeTotal')
      .addSelect('MAX(o.created_at)', 'lastOrderAt')
      .where('o.restaurant_id = :restaurantId', { restaurantId })
      .andWhere('o.status IN (:...statuses)', {
        statuses: ACTIVE_ORDER_STATUSES,
      })
      .setParameters({
        pending: OrderStatus.PENDING,
        confirmed: OrderStatus.CONFIRMED,
      })
      .groupBy('o.table_id')
      .getRawMany<{
        tableId: number;
        pendingCount: string;
        confirmedCount: string;
        activeTotal: string;
        lastOrderAt: Date;
      }>();

    const byTable = new Map(stats.map((s) => [Number(s.tableId), s]));
    return tables.map((table) => {
      const s = byTable.get(table.id);
      const pendingCount = Number(s?.pendingCount ?? 0);
      const confirmedCount = Number(s?.confirmedCount ?? 0);
      return {
        ...table,
        state:
          pendingCount > 0
            ? TableBoardState.NEW_ORDER
            : confirmedCount > 0
              ? TableBoardState.SERVING
              : TableBoardState.EMPTY,
        pendingCount,
        confirmedCount,
        activeTotal: Number(s?.activeTotal ?? 0),
        lastOrderAt: s?.lastOrderAt ?? null,
      };
    });
  }

  /** Table detail: the table plus its current (not yet completed) orders. */
  async detail(restaurantId: number, tableId: number) {
    const table = await this.findOne(restaurantId, tableId);
    const orders = await this.orderRepository.find({
      where: { tableId, status: In(ACTIVE_ORDER_STATUSES) },
      relations: { items: true },
      order: { createdAt: 'ASC', items: { id: 'ASC' } },
    });
    return {
      ...table,
      orders,
      total: orders.reduce((sum, o) => sum + o.total, 0),
    };
  }
}
