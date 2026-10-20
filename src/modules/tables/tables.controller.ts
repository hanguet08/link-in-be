import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { ApiProduces, ApiTags } from '@nestjs/swagger';
import { RestaurantAuth } from '../restaurants/decorators/restaurant-auth.decorator';
import { RestaurantRole } from '../restaurants/entities/restaurant-user.entity';
import { CreateTableDto, UpdateTableDto } from './dto/table.dto';
import { TablesService } from './tables.service';

@ApiTags('Tables')
@Controller('restaurants/:restaurantId/tables')
export class TablesController {
  constructor(private readonly tablesService: TablesService) {}

  @RestaurantAuth()
  @Get()
  list(@Param('restaurantId', ParseIntPipe) restaurantId: number) {
    return this.tablesService.list(restaurantId);
  }

  /** "Sơ đồ bàn": each table with state EMPTY / NEW_ORDER / SERVING. */
  @RestaurantAuth()
  @Get('overview')
  overview(@Param('restaurantId', ParseIntPipe) restaurantId: number) {
    return this.tablesService.overview(restaurantId);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Post()
  create(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Body() dto: CreateTableDto,
  ) {
    return this.tablesService.create(restaurantId, dto);
  }

  /** "Chi tiết bàn": table + current orders. */
  @RestaurantAuth()
  @Get(':tableId')
  detail(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('tableId', ParseIntPipe) tableId: number,
  ) {
    return this.tablesService.detail(restaurantId, tableId);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Patch(':tableId')
  update(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('tableId', ParseIntPipe) tableId: number,
    @Body() dto: UpdateTableDto,
  ) {
    return this.tablesService.update(restaurantId, tableId, dto);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Delete(':tableId')
  remove(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('tableId', ParseIntPipe) tableId: number,
  ) {
    return this.tablesService.remove(restaurantId, tableId);
  }

  @RestaurantAuth(RestaurantRole.OWNER)
  @Post(':tableId/regenerate-qr')
  regenerateQr(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('tableId', ParseIntPipe) tableId: number,
  ) {
    return this.tablesService.regenerateQrToken(restaurantId, tableId);
  }

  /** The order link encoded in the QR (for rendering on the client). */
  @RestaurantAuth(RestaurantRole.OWNER)
  @Get(':tableId/qr')
  qr(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('tableId', ParseIntPipe) tableId: number,
  ) {
    return this.tablesService.getQr(restaurantId, tableId);
  }

  /** "Tải QR (PNG)" */
  @RestaurantAuth(RestaurantRole.OWNER)
  @Get(':tableId/qr.png')
  @Header('Content-Type', 'image/png')
  @ApiProduces('image/png')
  async qrPng(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @Param('tableId', ParseIntPipe) tableId: number,
  ) {
    const png = await this.tablesService.getQrPng(restaurantId, tableId);
    return new StreamableFile(png, {
      disposition: `attachment; filename="table-${tableId}-qr.png"`,
    });
  }
}
