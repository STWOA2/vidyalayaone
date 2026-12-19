export interface ContextClaims {
  sub: string;
  role: string;
  permissions: string[];
  schoolId: string;
  requestId: string;
  /** Audience: one service, or every backend service the token may be forwarded to. */
  aud: string | string[];
}

export interface ServiceClaims {
  sub: string;
  aud: string;
  requestId: string;
}

export interface MintOptions {
  ttlSeconds?: number;
}

export const DEFAULT_TTL_SECONDS = 60;
