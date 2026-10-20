import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthUser } from '../../auth/auth.types';
import {
  RestaurantRole,
  RestaurantUserEntity,
} from '../entities/restaurant-user.entity';
import { RestaurantsService } from '../restaurants.service';

export const RESTAURANT_ROLES_KEY = 'restaurantRoles';

@Injectable()
export class RestaurantAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly restaurantsService: RestaurantsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<
        Request & { user?: AuthUser; membership?: RestaurantUserEntity }
      >();
    const user = request.user;
    const restaurantId = Number(request.params.restaurantId);

    if (!user) return false;
    if (!Number.isInteger(restaurantId)) {
      throw new BadRequestException('restaurantId không hợp lệ');
    }

    const membership = await this.restaurantsService.findActiveMembership(
      restaurantId,
      user.id,
    );
    if (!membership) {
      throw new ForbiddenException('Bạn không thuộc quán này');
    }

    const roles = this.reflector.getAllAndOverride<RestaurantRole[]>(
      RESTAURANT_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (roles?.length && !roles.includes(membership.role)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này');
    }

    request.membership = membership;
    return true;
  }
}
