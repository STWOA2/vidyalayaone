import { jwtVerify, importSPKI, importPKCS8 } from "jose";
import type { KeyInput, JWTVerifyOptions, CryptoKey as JoseCryptoKey } from "jose";
import type { ContextClaims, ServiceClaims } from "./types.js";

export async function verifyContextToken(
  token: string,
  publicKey: KeyInput,
  expectedAudience?: string,
): Promise<ContextClaims> {
  const opts: JWTVerifyOptions = { algorithms: ["EdDSA"] };
  if (expectedAudience) {
    opts.audience = expectedAudience;
  }

  const { payload } = await jwtVerify(token, publicKey, opts);

  return {
    sub: payload.sub!,
    role: payload.role as string,
    permissions: payload.permissions as string[],
    schoolId: payload.schoolId as string,
    requestId: payload.requestId as string,
    aud: typeof payload.aud === "string" ? payload.aud : payload.aud![0],
  };
}

export async function verifyServiceToken(
  token: string,
  publicKey: KeyInput,
  expectedAudience?: string,
): Promise<ServiceClaims> {
  const opts: JWTVerifyOptions = { algorithms: ["EdDSA"] };
  if (expectedAudience) {
    opts.audience = expectedAudience;
  }

  const { payload } = await jwtVerify(token, publicKey, opts);

  return {
    sub: payload.sub!,
    aud: typeof payload.aud === "string" ? payload.aud : payload.aud![0],
    requestId: payload.requestId as string,
  };
}

export async function importPublicKey(pem: string): Promise<JoseCryptoKey> {
  return importSPKI(pem, "EdDSA");
}

export async function importPrivateKey(pem: string): Promise<JoseCryptoKey> {
  return importPKCS8(pem, "EdDSA");
}
