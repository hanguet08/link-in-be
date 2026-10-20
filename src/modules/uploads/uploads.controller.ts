import {
  Controller,
  Param,
  ParseIntPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { RestaurantAuth } from '../restaurants/decorators/restaurant-auth.decorator';
import { RestaurantRole } from '../restaurants/entities/restaurant-user.entity';
import { UploadsService } from './uploads.service';

@ApiTags('Uploads')
@Controller('restaurants/:restaurantId/uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  /**
   * Upload an image (multipart/form-data, field "file").
   * Returns `{ url }` — put it in logoUrl / imageUrl of the restaurant,
   * category or menu item.
   */
  @RestaurantAuth(RestaurantRole.OWNER)
  @Post('images')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  uploadImage(
    @Param('restaurantId', ParseIntPipe) restaurantId: number,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.uploadsService.saveImage(restaurantId, file);
  }
}
