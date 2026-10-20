import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { RestaurantEntity } from './entities/restaurant.entity';
import { RestaurantUserEntity } from './entities/restaurant-user.entity';
import { RestaurantAccessGuard } from './guards/restaurant-access.guard';
import {
  RestaurantsController,
  StaffController,
} from './restaurants.controller';
import { RestaurantsService } from './restaurants.service';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([RestaurantEntity, RestaurantUserEntity]),
  ],
  providers: [RestaurantsService, RestaurantAccessGuard],
  controllers: [RestaurantsController, StaffController],
  // Feature modules use @RestaurantAuth(), whose guard needs RestaurantsService.
  exports: [RestaurantsService, RestaurantAccessGuard],
})
export class RestaurantsModule {}
