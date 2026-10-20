import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '../../../common/database/decimal.transformer';
import { RestaurantEntity } from '../../restaurants/entities/restaurant.entity';
import { CategoryEntity } from './category.entity';

@Entity('menu_items')
export class MenuItemEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column()
  restaurantId: number;

  @ManyToOne(() => RestaurantEntity, { onDelete: 'CASCADE' })
  restaurant: RestaurantEntity;

  @Index()
  @Column()
  categoryId: number;

  @ManyToOne(() => CategoryEntity, (c) => c.items, { onDelete: 'RESTRICT' })
  category: CategoryEntity;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
    transformer: decimalTransformer,
  })
  price: number;

  @Column({ type: 'varchar', nullable: true })
  imageUrl: string | null;

  /** false = "Hết món": still shown in admin, hidden from customers. */
  @Column({ default: true })
  isAvailable: boolean;

  @Column({ default: 0 })
  sortOrder: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
