import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '../../../common/database/decimal.transformer';
import { RestaurantEntity } from '../../restaurants/entities/restaurant.entity';
import { TableEntity } from '../../tables/entities/table.entity';
import { OrderItemEntity } from './order-item.entity';
import { OrderStatusHistoryEntity } from './order-status-history.entity';
import { OrderStatus } from './order-status.enum';

export { ACTIVE_ORDER_STATUSES, OrderStatus } from './order-status.enum';

const money = {
  type: 'numeric' as const,
  precision: 12,
  scale: 2,
  default: 0,
  transformer: decimalTransformer,
};

@Entity('orders')
@Index(['restaurantId', 'status'])
@Index(['tableId', 'status'])
export class OrderEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  restaurantId: number;

  @ManyToOne(() => RestaurantEntity, { onDelete: 'CASCADE' })
  restaurant: RestaurantEntity;

  @Column()
  tableId: number;

  @ManyToOne(() => TableEntity, { onDelete: 'RESTRICT' })
  table: TableEntity;

  @Column({ unique: true })
  orderCode: string;

  @Column({ type: 'enum', enum: OrderStatus, default: OrderStatus.PENDING })
  status: OrderStatus;

  @Column(money)
  subtotal: number;

  @Column(money)
  discount: number;

  @Column(money)
  total: number;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @OneToMany(() => OrderItemEntity, (item) => item.order, {
    cascade: ['insert'],
  })
  items: OrderItemEntity[];

  @OneToMany(() => OrderStatusHistoryEntity, (h) => h.order, {
    cascade: ['insert'],
  })
  statusHistory: OrderStatusHistoryEntity[];

  /** Used by the auto-complete job. */
  @Column({ type: 'timestamptz', nullable: true })
  confirmedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
