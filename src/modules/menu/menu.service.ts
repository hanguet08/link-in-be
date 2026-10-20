import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, ILike, In, Repository } from 'typeorm';
import { paginate } from '../../common/dto/pagination.dto';
import {
  CreateCategoryDto,
  CreateMenuItemDto,
  ListMenuItemsQueryDto,
  UpdateCategoryDto,
  UpdateMenuItemDto,
} from './dto/menu.dto';
import { CategoryEntity, CategoryStatus } from './entities/category.entity';
import { MenuItemEntity } from './entities/menu-item.entity';

@Injectable()
export class MenuService {
  constructor(
    @InjectRepository(CategoryEntity)
    private readonly categoryRepository: Repository<CategoryEntity>,
    @InjectRepository(MenuItemEntity)
    private readonly itemRepository: Repository<MenuItemEntity>,
  ) {}

  // ---------- Categories ----------

  listCategories(restaurantId: number) {
    return this.categoryRepository
      .createQueryBuilder('c')
      .loadRelationCountAndMap('c.itemCount', 'c.items')
      .where('c.restaurant_id = :restaurantId', { restaurantId })
      .orderBy('c.sort_order', 'ASC')
      .addOrderBy('c.id', 'ASC')
      .getMany();
  }

  createCategory(restaurantId: number, dto: CreateCategoryDto) {
    return this.categoryRepository.save(
      this.categoryRepository.create({ ...dto, restaurantId }),
    );
  }

  async findCategory(restaurantId: number, categoryId: number) {
    const category = await this.categoryRepository.findOneBy({
      id: categoryId,
      restaurantId,
    });
    if (!category) throw new NotFoundException('Không tìm thấy nhóm món');
    return category;
  }

  async updateCategory(
    restaurantId: number,
    categoryId: number,
    dto: UpdateCategoryDto,
  ) {
    const category = await this.findCategory(restaurantId, categoryId);
    Object.assign(category, dto);
    return this.categoryRepository.save(category);
  }

  async removeCategory(restaurantId: number, categoryId: number) {
    const category = await this.findCategory(restaurantId, categoryId);
    if (await this.itemRepository.existsBy({ categoryId })) {
      throw new ConflictException(
        'Nhóm món vẫn còn món, hãy chuyển hoặc xoá các món trước',
      );
    }
    await this.categoryRepository.delete(category.id);
    return { success: true };
  }

  // ---------- Menu items ----------

  async listItems(restaurantId: number, query: ListMenuItemsQueryDto) {
    const where: FindOptionsWhere<MenuItemEntity> = { restaurantId };
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.isAvailable !== undefined) where.isAvailable = query.isAvailable;
    if (query.q) where.name = ILike(`%${query.q}%`);

    const [items, total] = await this.itemRepository.findAndCount({
      where,
      relations: { category: true },
      order: { sortOrder: 'ASC', id: 'ASC' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
    return paginate(items, total, query);
  }

  async createItem(restaurantId: number, dto: CreateMenuItemDto) {
    await this.findCategory(restaurantId, dto.categoryId);
    const item = await this.itemRepository.save(
      this.itemRepository.create({ ...dto, restaurantId }),
    );
    return this.findItem(restaurantId, item.id);
  }

  async findItem(restaurantId: number, itemId: number) {
    const item = await this.itemRepository.findOne({
      where: { id: itemId, restaurantId },
      relations: { category: true },
    });
    if (!item) throw new NotFoundException('Không tìm thấy món');
    return item;
  }

  async updateItem(
    restaurantId: number,
    itemId: number,
    dto: UpdateMenuItemDto,
  ) {
    const item = await this.findItem(restaurantId, itemId);
    if (dto.categoryId && dto.categoryId !== item.categoryId) {
      await this.findCategory(restaurantId, dto.categoryId);
    }
    await this.itemRepository.update(item.id, dto);
    return this.findItem(restaurantId, itemId);
  }

  async removeItem(restaurantId: number, itemId: number) {
    const item = await this.findItem(restaurantId, itemId);
    // order_items keep a name/price snapshot; menu_item_id becomes NULL.
    await this.itemRepository.delete(item.id);
    return { success: true };
  }

  // ---------- Used by the public / order flow ----------

  /** Active categories with their items, for the customer menu screen. */
  getPublicMenu(restaurantId: number) {
    return this.categoryRepository.find({
      where: { restaurantId, status: CategoryStatus.ACTIVE },
      relations: { items: true },
      order: {
        sortOrder: 'ASC',
        id: 'ASC',
        items: { sortOrder: 'ASC', id: 'ASC' },
      },
    });
  }

  /**
   * Load items a customer may order. Throws if any id is unknown,
   * belongs to another restaurant, is unavailable or in a hidden category.
   */
  async findOrderableItems(restaurantId: number, ids: number[]) {
    const unique = [...new Set(ids)];
    const items = await this.itemRepository.find({
      where: {
        id: In(unique),
        restaurantId,
        isAvailable: true,
        category: { status: CategoryStatus.ACTIVE },
      },
    });
    if (items.length !== unique.length) {
      const found = new Set(items.map((i) => i.id));
      throw new BadRequestException({
        message: 'Một số món không tồn tại hoặc đã hết',
        unavailableItemIds: unique.filter((id) => !found.has(id)),
      });
    }
    return new Map(items.map((i) => [i.id, i]));
  }
}
