import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import type { JwtPayload } from '../auth/auth.types';
import { OrderEntity } from '../orders/entities/order.entity';
import { RestaurantsService } from '../restaurants/restaurants.service';
import { TablesService } from '../tables/tables.service';

export const RealtimeEvent = {
  ORDER_CREATED: 'order.created',
  ORDER_UPDATED: 'order.updated',
} as const;

const restaurantRoom = (id: number) => `restaurant:${id}`;
const tableRoom = (id: number) => `table:${id}`;

/**
 * Socket.IO endpoint: ws(s)://<host>/realtime
 *
 * - Staff app:  io('/realtime', { auth: { token: '<JWT>' } })
 *   → joins a room for every restaurant they belong to and receives
 *     `order.created` / `order.updated` for those restaurants.
 * - Customer:   io('/realtime', { auth: { qrToken: '<table token>' } })
 *   → receives `order.updated` for orders placed at that table.
 */
@WebSocketGateway({ namespace: '/realtime', cors: { origin: '*' } })
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  private readonly server: Namespace;

  constructor(
    private readonly jwtService: JwtService,
    private readonly restaurantsService: RestaurantsService,
    private readonly tablesService: TablesService,
  ) {}

  async handleConnection(client: Socket) {
    const auth = client.handshake.auth as {
      token?: string;
      qrToken?: string;
    };
    const token =
      auth.token ??
      client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

    try {
      if (token) {
        const payload = await this.jwtService.verifyAsync<JwtPayload>(token);
        const restaurantIds =
          await this.restaurantsService.findMemberRestaurantIds(payload.sub);
        await client.join(restaurantIds.map(restaurantRoom));
        client.emit('ready', { role: 'staff', restaurantIds });
        return;
      }
      if (auth.qrToken) {
        const table = await this.tablesService.findActiveByQrToken(
          auth.qrToken,
        );
        await client.join(tableRoom(table.id));
        client.emit('ready', { role: 'customer', tableId: table.id });
        return;
      }
      throw new Error('missing credentials');
    } catch (err) {
      this.logger.debug(`Rejected socket ${client.id}: ${String(err)}`);
      client.emit('error', { message: 'Unauthorized' });
      client.disconnect(true);
    }
  }

  emitOrderCreated(order: OrderEntity) {
    this.server
      .to(restaurantRoom(order.restaurantId))
      .emit(RealtimeEvent.ORDER_CREATED, order);
  }

  emitOrderUpdated(order: OrderEntity) {
    this.server
      .to([restaurantRoom(order.restaurantId), tableRoom(order.tableId)])
      .emit(RealtimeEvent.ORDER_UPDATED, order);
  }
}
