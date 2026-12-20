import { SignJWT } from "jose";
import type { KeyInput } from "jose";
import type { ContextClaims, MintOptions } from "./types.js";
import { DEFAULT_TTL_SECONDS } from "./types.js";

export async function mintContextToken(
  claims: ContextClaims,
  privateKey: KeyInput,
  options?: MintOptions,
): Promise<string> {
  const ttl = options?.ttlSeconds ?? DEFAULT_TTL_SECONDS;

  return new SignJWT({
    role: claims.role,
    permissions: claims.permissions,
    schoolId: claims.schoolId,
    requestId: claims.requestId,
  })
    .setProtectedHeader({ alg: "EdDSA" })
    .setSubject(claims.sub)
    .setAudience(claims.aud)
    .setIssuedAt()
    .setExpirationTime(`${ttl}s`)
    .sign(privateKey);
}

export async function mintServiceToken(
  serviceName: string,
  audience: string,
  requestId: string,
  privateKey: KeyInput,
  options?: MintOptions,
): Promise<string> {
  const ttl = options?.ttlSeconds ?? DEFAULT_TTL_SECONDS;

  return new SignJWT({
    requestId,
  })
    .setProtectedHeader({ alg: "EdDSA" })
    .setSubject(`service:${serviceName}`)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${ttl}s`)
    .sign(privateKey);
}
