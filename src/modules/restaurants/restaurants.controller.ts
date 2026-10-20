import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RestaurantAuth } from './decorators/restaurant-auth.decorator';
import {
  AddStaffDto,
  CreateRestaurantDto,
  UpdateRestaurantDto,
  UpdateStaffDto,
} from './dto/restaurant.dto';
import { RestaurantRole } from './entities/restaurant-user.entity';
import { RestaurantsService } from './restaurants.service';

@ApiTags('Restaurants')
@Controller('restaurants')
export class RestaurantsController {
  constructor(private readonly restaurantsService: RestaurantsService) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateRestaurantDto) {
    return this.restaurantsService.create(user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get()
  findMine(@CurrentUser() user: AuthUser) {
    return this.restaurantsService.findMine(user.id);
  }

  @RestaurantAuth()
  @Get(':restaurantId')
  findOne(@Param('restaurantId', ParseIntPipe) restaurantId: number) {
    return this.restaurantsService.findOne(restaurantId);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Patch(':restaurantId')
  update(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Body() dto: UpdateRestaurantDto,
  ) {
    return this.restaurantsService.update(restaurantId, dto);
  }
}

@ApiTags('Staff')
@Controller('restaurants/:restaurantId/staff')
export class StaffController {
  constructor(private readonly restaurantsService: RestaurantsService) {}

  @RestaurantAuth(RestaurantRole.OWNER)
  @Get()
  list(@Param('restaurantId', ParseIntPipe) restaurantId: number) {
    return this.restaurantsService.listStaff(restaurantId);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Post()
  add(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Body() dto: AddStaffDto,
  ) {
    return this.restaurantsService.addStaff(restaurantId, dto);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Patch(':memberId')
  update(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('memberId', ParseIntPipe) memberId: number,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.restaurantsService.updateStaff(
      restaurantId,
      memberId,
      user.id,
      dto,
    );
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Delete(':memberId')
  remove(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('memberId', ParseIntPipe) memberId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.restaurantsService.removeStaff(restaurantId, memberId, user.id);
  }
}
