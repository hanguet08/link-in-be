import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RestaurantsModule } from '../restaurants/restaurants.module';
import { CategoryEntity } from './entities/category.entity';
import { MenuItemEntity } from './entities/menu-item.entity';
import { CategoriesController, MenuItemsController } from './menu.controller';
import { MenuService } from './menu.service';

@Module({
  imports: [
    RestaurantsModule,
    TypeOrmModule.forFeature([CategoryEntity, MenuItemEntity]),
  ],
  providers: [MenuService],
  controllers: [CategoriesController, MenuItemsController],
  exports: [MenuService],
})
export class MenuModule {}
