import {
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as webpush from 'web-push';
import { UserStatus } from '../auth/entities/user.entity';
import {
  MemberStatus,
  RestaurantUserEntity,
} from '../restaurants/entities/restaurant-user.entity';
import { CreatePushSubscriptionDto } from './dto/push.dto';
import { PushSubscriptionEntity } from './entities/push-subscription.entity';

/** JSON the service worker receives in its `push` event. */
export interface PushPayload {
  type: string;
  title: string;
  body: string;
  /** Notifications with the same tag replace each other on the device. */
  tag?: string;
  data?: Record<string, unknown>;
}

@Injectable()
export class PushService implements OnModuleInit {
  private readonly logger = new Logger(PushService.name);
  private enabled = false;

  constructor(
    @InjectRepository(PushSubscriptionEntity)
    private readonly subscriptionRepository: Repository<PushSubscriptionEntity>,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    const publicKey = this.config.get<string>('VAPID_PUBLIC_KEY');
    const privateKey = this.config.get<string>('VAPID_PRIVATE_KEY');
    if (!publicKey || !privateKey) {
      this.logger.warn(
        'VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY not set: Web Push is disabled',
      );
      return;
    }
    webpush.setVapidDetails(
      this.config.get('VAPID_SUBJECT', 'mailto:admin@example.com'),
      publicKey,
      privateKey,
    );
    this.enabled = true;
  }

  getPublicKey() {
    if (!this.enabled) {
      throw new ServiceUnavailableException('Web Push chưa được cấu hình');
    }
    return { publicKey: this.config.get<string>('VAPID_PUBLIC_KEY') };
  }

  /** Upsert by endpoint: a device that logs in as another user is reassigned. */
  async subscribe(
    userId: number,
    dto: CreatePushSubscriptionDto,
    userAgent?: string,
  ) {
    await this.subscriptionRepository.upsert(
      {
        userId,
        endpoint: dto.endpoint,
        p256dh: dto.keys.p256dh,
        auth: dto.keys.auth,
        userAgent: userAgent?.slice(0, 255) ?? null,
      },
      ['endpoint'],
    );
    return { success: true };
  }

  async unsubscribe(userId: number, endpoint: string) {
    await this.subscriptionRepository.delete({ userId, endpoint });
    return { success: true };
  }

  async sendToUser(userId: number, payload: PushPayload) {
    const subs = await this.subscriptionRepository.findBy({ userId });
    return this.sendMany(subs, payload);
  }

  /** Notify every active member of the restaurant on all their devices. */
  async sendToRestaurant(restaurantId: number, payload: PushPayload) {
    if (!this.enabled) return { sent: 0, failed: 0 };
    const subs = await this.subscriptionRepository
      .createQueryBuilder('s')
      .innerJoin('s.user', 'u', 'u.status = :userStatus', {
        userStatus: UserStatus.ACTIVE,
      })
      .innerJoin(
        RestaurantUserEntity,
        'm',
        'm.user_id = s.user_id AND m.restaurant_id = :restaurantId AND m.status = :memberStatus',
        { restaurantId, memberStatus: MemberStatus.ACTIVE },
      )
      .getMany();
    return this.sendMany(subs, payload);
  }

  private async sendMany(subs: PushSubscriptionEntity[], payload: PushPayload) {
    if (!this.enabled || !subs.length) return { sent: 0, failed: 0 };
    const body = JSON.stringify(payload);
    const results = await Promise.allSettled(
      subs.map((s) =>
        webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          body,
          // A new order is only useful for a few minutes.
          { TTL: 600, urgency: 'high' },
        ),
      ),
    );

    const expired: number[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') return;
      const statusCode = (r.reason as { statusCode?: number })?.statusCode;
      // 404/410: the browser revoked the subscription — forget it.
      if (statusCode === 404 || statusCode === 410) expired.push(subs[i].id);
      else this.logger.warn(`Push failed (${statusCode}): ${String(r.reason)}`);
    });
    if (expired.length) await this.subscriptionRepository.delete(expired);

    const failed = results.filter((r) => r.status === 'rejected').length;
    return { sent: results.length - failed, failed };
  }
}
