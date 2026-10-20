import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { slugify } from '../../common/utils/random.util';
import { AuthService } from '../auth/auth.service';
import { UserStatus } from '../auth/entities/user.entity';
import {
  AddStaffDto,
  CreateRestaurantDto,
  UpdateRestaurantDto,
  UpdateStaffDto,
} from './dto/restaurant.dto';
import { RestaurantEntity } from './entities/restaurant.entity';
import {
  MemberStatus,
  RestaurantRole,
  RestaurantUserEntity,
} from './entities/restaurant-user.entity';

@Injectable()
export class RestaurantsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(RestaurantEntity)
    private readonly restaurantRepository: Repository<RestaurantEntity>,
    @InjectRepository(RestaurantUserEntity)
    private readonly memberRepository: Repository<RestaurantUserEntity>,
    private readonly authService: AuthService,
  ) {}

  // ---------- Restaurants ----------

  /** The creator becomes OWNER of the new restaurant. */
  async create(userId: number, dto: CreateRestaurantDto) {
    const slug = dto.slug ?? (await this.generateUniqueSlug(dto.name));
    await this.assertSlugAvailable(slug);

    return this.dataSource.transaction(async (manager) => {
      const restaurant = await manager.save(
        manager.create(RestaurantEntity, { ...dto, slug }),
      );
      await manager.save(
        manager.create(RestaurantUserEntity, {
          restaurantId: restaurant.id,
          userId,
          role: RestaurantRole.OWNER,
        }),
      );
      return restaurant;
    });
  }

  /** Restaurants the user belongs to, with their role in each. */
  async findMine(userId: number) {
    const memberships = await this.memberRepository.find({
      where: { userId, status: MemberStatus.ACTIVE },
      relations: { restaurant: true },
      order: { createdAt: 'ASC' },
    });
    return memberships.map((m) => ({ ...m.restaurant, role: m.role }));
  }

  async findOne(id: number) {
    const restaurant = await this.restaurantRepository.findOneBy({ id });
    if (!restaurant) throw new NotFoundException('Không tìm thấy quán');
    return restaurant;
  }

  async update(id: number, dto: UpdateRestaurantDto) {
    const restaurant = await this.findOne(id);
    if (dto.slug && dto.slug !== restaurant.slug) {
      await this.assertSlugAvailable(dto.slug);
    }
    Object.assign(restaurant, dto);
    return this.restaurantRepository.save(restaurant);
  }

  findActiveMembership(restaurantId: number, userId: number) {
    return this.memberRepository.findOne({
      where: {
        restaurantId,
        userId,
        status: MemberStatus.ACTIVE,
        user: { status: UserStatus.ACTIVE },
      },
      relations: { user: true },
    });
  }

  /** Restaurant ids a user can receive realtime events for. */
  async findMemberRestaurantIds(userId: number): Promise<number[]> {
    const rows = await this.memberRepository.find({
      select: { restaurantId: true },
      where: {
        userId,
        status: MemberStatus.ACTIVE,
        user: { status: UserStatus.ACTIVE },
      },
    });
    return rows.map((r) => r.restaurantId);
  }

  // ---------- Staff ----------

  listStaff(restaurantId: number) {
    return this.memberRepository.find({
      where: { restaurantId },
      relations: { user: true },
      order: { role: 'ASC', createdAt: 'ASC' },
    });
  }

  /**
   * Add a member by email. If the email has no account yet, `name` and
   * `password` are required and an account is created for them.
   */
  async addStaff(restaurantId: number, dto: AddStaffDto) {
    let user = await this.authService.findByEmail(dto.email);
    if (!user) {
      if (!dto.name || !dto.password) {
        throw new BadRequestException(
          'Email chưa có tài khoản: cần nhập name và password để tạo mới',
        );
      }
      user = await this.authService.createUser({
        name: dto.name,
        email: dto.email,
        password: dto.password,
      });
    }

    const existing = await this.memberRepository.findOneBy({
      restaurantId,
      userId: user.id,
    });
    if (existing) {
      throw new ConflictException('Người này đã là thành viên của quán');
    }

    const member = await this.memberRepository.save(
      this.memberRepository.create({
        restaurantId,
        userId: user.id,
        role: dto.role ?? RestaurantRole.STAFF,
      }),
    );
    return this.findMember(restaurantId, member.id);
  }

  async updateStaff(
    restaurantId: number,
    memberId: number,
    currentUserId: number,
    dto: UpdateStaffDto,
  ) {
    const member = await this.findMember(restaurantId, memberId);
    this.assertNotSelf(member, currentUserId);
    Object.assign(member, dto);
    await this.memberRepository.save(member);
    return this.findMember(restaurantId, memberId);
  }

  async removeStaff(
    restaurantId: number,
    memberId: number,
    currentUserId: number,
  ) {
    const member = await this.findMember(restaurantId, memberId);
    this.assertNotSelf(member, currentUserId);
    await this.memberRepository.delete(member.id);
    return { success: true };
  }

  private async findMember(restaurantId: number, memberId: number) {
    const member = await this.memberRepository.findOne({
      where: { id: memberId, restaurantId },
      relations: { user: true },
    });
    if (!member) throw new NotFoundException('Không tìm thấy nhân viên');
    return member;
  }

  /** Prevents an owner from locking themselves out. */
  private assertNotSelf(member: RestaurantUserEntity, currentUserId: number) {
    if (member.userId === currentUserId) {
      throw new BadRequestException(
        'Không thể tự thay đổi quyền hoặc xoá chính mình',
      );
    }
  }

  private async assertSlugAvailable(slug: string) {
    if (await this.restaurantRepository.existsBy({ slug })) {
      throw new ConflictException('Slug đã được sử dụng');
    }
  }

  private async generateUniqueSlug(name: string): Promise<string> {
    const base = slugify(name) || 'quan';
    let slug = base;
    while (await this.restaurantRepository.existsBy({ slug })) {
      slug = `${base}-${randomBytes(2).toString('hex')}`;
    }
    return slug;
  }
}
