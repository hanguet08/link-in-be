import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RestaurantRole } from '../entities/restaurant-user.entity';
import {
  RESTAURANT_ROLES_KEY,
  RestaurantAccessGuard,
} from '../guards/restaurant-access.guard';

/**
 * Protect a route under `/restaurants/:restaurantId/...`.
 * The caller must be an active member of that restaurant; pass roles to
 * restrict further (e.g. `@RestaurantAuth(RestaurantRole.OWNER)`).
 */
export const RestaurantAuth = (...roles: RestaurantRole[]) =>
  applyDecorators(
    SetMetadata(RESTAURANT_ROLES_KEY, roles),
    UseGuards(JwtAuthGuard, RestaurantAccessGuard),
    ApiBearerAuth(),
  );
