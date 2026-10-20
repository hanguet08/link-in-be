export interface JwtPayload {
  sub: number;
  email: string;
}

/** Shape of `request.user` after JwtAuthGuard. */
export interface AuthUser {
  id: number;
  email: string;
}
