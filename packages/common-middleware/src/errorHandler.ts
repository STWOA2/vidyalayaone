import { Request, Response, NextFunction, ErrorRequestHandler } from "express";
import { logger } from "@vidyalayaone/logger";
import { getTenantContext } from "@vidyalayaone/tenant-extension";
import { AppError } from "./types.js";

export const errorHandler: ErrorRequestHandler = (
  err: AppError,
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  const statusCode = err.statusCode || 500;

  let requestId: string | undefined;
  try {
    const ctx = getTenantContext();
    if (ctx && ctx.kind === "request") {
      requestId = ctx.requestId;
    }
  } catch {
    // no context available
  }

  logger.error("Request error", {
    statusCode,
    message: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    isOperational: err.isOperational ?? false,
  });

  res.status(statusCode).json({
    success: false,
    error: {
      message: statusCode >= 500 ? "Internal Server Error" : err.message,
      requestId,
    },
    timestamp: new Date().toISOString(),
  });
};
