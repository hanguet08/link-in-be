// Kept separate from order.entity.ts: order-status-history.entity.ts needs
// the enum at decoration time and would otherwise hit a circular import.

export enum OrderStatus {
  /** Customer just sent it — "Đơn mới". */
  PENDING = 'PENDING',
  /** Staff tapped "Đã nhận". */
  CONFIRMED = 'CONFIRMED',
  /** Served / moved to history (manually or automatically). */
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

/** Orders still shown on the board (not yet moved to history). */
export const ACTIVE_ORDER_STATUSES = [
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
];
