import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RestaurantAuth } from '../restaurants/decorators/restaurant-auth.decorator';
import { RestaurantRole } from '../restaurants/entities/restaurant-user.entity';
import {
  CreateCategoryDto,
  CreateMenuItemDto,
  ListMenuItemsQueryDto,
  SetAvailabilityDto,
  UpdateCategoryDto,
  UpdateMenuItemDto,
} from './dto/menu.dto';
import { MenuService } from './menu.service';

@ApiTags('Menu - Categories')
@Controller('restaurants/:restaurantId/categories')
export class CategoriesController {
  constructor(private readonly menuService: MenuService) {}

  @RestaurantAuth()
  @Get()
  list(@Param('restaurantId', ParseIntPipe) restaurantId: number) {
    return this.menuService.listCategories(restaurantId);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Post()
  create(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Body() dto: CreateCategoryDto,
  ) {
    return this.menuService.createCategory(restaurantId, dto);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Patch(':categoryId')
  update(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('categoryId', ParseIntPipe) categoryId: number,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.menuService.updateCategory(restaurantId, categoryId, dto);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Delete(':categoryId')
  remove(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('categoryId', ParseIntPipe) categoryId: number,
  ) {
    return this.menuService.removeCategory(restaurantId, categoryId);
  }
}

@ApiTags('Menu - Items')
@Controller('restaurants/:restaurantId/menu-items')
export class MenuItemsController {
  constructor(private readonly menuService: MenuService) {}

  /** Paginated list with filters: ?categoryId=&q=&isAvailable=&page=&limit= */
  @RestaurantAuth()
  @Get()
  list(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Query() query: ListMenuItemsQueryDto,
  ) {
    return this.menuService.listItems(restaurantId, query);
  }

  @RestaurantAuth()
  @Get(':itemId')
  findOne(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('itemId', ParseIntPipe) itemId: number,
  ) {
    return this.menuService.findItem(restaurantId, itemId);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Post()
  create(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Body() dto: CreateMenuItemDto,
  ) {
    return this.menuService.createItem(restaurantId, dto);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Patch(':itemId')
  update(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() dto: UpdateMenuItemDto,
  ) {
    return this.menuService.updateItem(restaurantId, itemId, dto);
  }

  /** Quick "Hết món / Còn món" toggle — staff can do this too. */
  @RestaurantAuth()
  @Patch(':itemId/availability')
  setAvailability(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() dto: SetAvailabilityDto,
  ) {
    return this.menuService.updateItem(restaurantId, itemId, dto);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Delete(':itemId')
  remove(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('itemId', ParseIntPipe) itemId: number,
  ) {
    return this.menuService.removeItem(restaurantId, itemId);
  }
}
