import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { UserEntity } from '../../auth/entities/user.entity';
import { RestaurantEntity } from './restaurant.entity';

export enum RestaurantRole {
  OWNER = 'OWNER',
  STAFF = 'STAFF',
}

export enum MemberStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

@Entity('restaurant_users')
@Unique(['restaurantId', 'userId'])
export class RestaurantUserEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  restaurantId: number;

  @ManyToOne(() => RestaurantEntity, (r) => r.members, { onDelete: 'CASCADE' })
  restaurant: RestaurantEntity;

  @Column()
  userId: number;

  @ManyToOne(() => UserEntity, (u) => u.memberships, { onDelete: 'CASCADE' })
  user: UserEntity;

  @Column({ type: 'enum', enum: RestaurantRole, default: RestaurantRole.STAFF })
  role: RestaurantRole;

  @Column({ type: 'enum', enum: MemberStatus, default: MemberStatus.ACTIVE })
  status: MemberStatus;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
