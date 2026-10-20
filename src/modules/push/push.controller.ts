import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  CreatePushSubscriptionDto,
  DeletePushSubscriptionDto,
} from './dto/push.dto';
import { PushService } from './push.service';

/**
 * Staff PWA flow:
 *  1. GET  /push/vapid-public-key
 *  2. registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })
 *  3. POST /push/subscriptions  with subscription.toJSON()
 */
@ApiTags('Web Push')
@Controller('push')
export class PushController {
  constructor(private readonly pushService: PushService) {}

  @Get('vapid-public-key')
  publicKey() {
    return this.pushService.getPublicKey();
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('subscriptions')
  subscribe(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreatePushSubscriptionDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.pushService.subscribe(user.id, dto, userAgent);
  }

  /** Call on logout so the device stops receiving this user's alerts. */
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Delete('subscriptions')
  unsubscribe(
    @CurrentUser() user: AuthUser,
    @Body() dto: DeletePushSubscriptionDto,
  ) {
    return this.pushService.unsubscribe(user.id, dto.endpoint);
  }

  /** Send a test notification to all of the caller's devices. */
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('test')
  @HttpCode(HttpStatus.OK)
  test(@CurrentUser() user: AuthUser) {
    return this.pushService.sendToUser(user.id, {
      type: 'test',
      title: 'QOrder',
      body: 'Thông báo đã hoạt động 🎉',
    });
  }
}
