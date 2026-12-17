export interface ContextClaims {
  sub: string;
  role: string;
  permissions: string[];
  schoolId: string;
  requestId: string;
  aud: string;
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
