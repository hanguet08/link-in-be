import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { RestaurantEntity } from '../../restaurants/entities/restaurant.entity';

export enum TableStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

@Entity('tables')
export class TableEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column()
  restaurantId: number;

  @ManyToOne(() => RestaurantEntity, { onDelete: 'CASCADE' })
  restaurant: RestaurantEntity;

  /** e.g. "Bàn 01" */
  @Column()
  name: string;

  /** Secret embedded in the table's QR link. Regenerate to invalidate old QR. */
  @Column({ unique: true })
  qrToken: string;

  @Column({ type: 'enum', enum: TableStatus, default: TableStatus.ACTIVE })
  status: TableStatus;

  @Column({ default: 0 })
  sortOrder: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
