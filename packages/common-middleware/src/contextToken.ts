import { Request, Response, NextFunction } from "express";
import {
  verifyContextToken,
  verifyServiceToken,
  importPublicKey,
} from "@vidyalayaone/context-token";
import type { ContextClaims } from "@vidyalayaone/context-token";
import { runWithRequestContext } from "@vidyalayaone/tenant-extension";
import { logger } from "@vidyalayaone/logger";
let cachedPublicKey: CryptoKey | null = null;
let cacheExpiry = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

async function getPublicKey(): Promise<CryptoKey> {
  const now = Date.now();
  if (cachedPublicKey && now < cacheExpiry) {
    return cachedPublicKey;
  }

  const pem = process.env.CONTEXT_TOKEN_PUBLIC_KEY;
  if (!pem) {
    throw new Error("CONTEXT_TOKEN_PUBLIC_KEY environment variable not set");
  }

  cachedPublicKey = await importPublicKey(pem);
  cacheExpiry = now + CACHE_TTL_MS;
  return cachedPublicKey;
}

declare global {
  namespace Express {
    interface Request {
      claims?: ContextClaims;
    }
  }
}

export function contextTokenMiddleware(serviceName: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const header = req.headers["x-context-token"];
    const token = Array.isArray(header) ? header[0] : header;

    if (!token) {
      res.status(401).json({
        success: false,
        error: { message: "Missing context token" },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    try {
      const publicKey = await getPublicKey();

      const isServiceToken = token.startsWith("svc:");
      if (isServiceToken) {
        const rawToken = token.slice(4);
        const serviceClaims = await verifyServiceToken(rawToken, publicKey, serviceName);
        runWithRequestContext(
          {
            userId: serviceClaims.sub,
            schoolId: "",
            role: "service",
            requestId: serviceClaims.requestId,
            permissions: [],
          },
          () => next(),
        );
        return;
      }

      const claims = await verifyContextToken(token, publicKey, serviceName);
      req.claims = claims;

      runWithRequestContext(
        {
          userId: claims.sub,
          schoolId: claims.schoolId,
          role: claims.role,
          requestId: claims.requestId,
          permissions: claims.permissions,
        },
        () => next(),
      );
    } catch (err) {
      logger.warn("Context token verification failed", {
        error: err instanceof Error ? err.message : String(err),
        url: req.url,
      });
      res.status(401).json({
        success: false,
        error: { message: "Invalid or expired context token" },
        timestamp: new Date().toISOString(),
      });
    }
  };
}

export function requirePermission(...permissions: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const claims = req.claims;
    if (!claims) {
      res.status(401).json({
        success: false,
        error: { message: "No claims available" },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const hasRequired = permissions.some((p) => claims.permissions.includes(p));
    if (!hasRequired) {
      res.status(403).json({
        success: false,
        error: { message: "Insufficient permissions" },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    next();
  };
}
