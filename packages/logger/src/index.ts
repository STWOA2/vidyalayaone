import { getTenantContext } from "@vidyalayaone/tenant-extension";

export type LogLevel = "debug" | "info" | "warn" | "error";

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

function getConfiguredLevel(): LogLevel {
  const env = process.env.LOG_LEVEL?.toLowerCase();
  if (env && env in LOG_LEVELS) return env as LogLevel;
  return process.env.NODE_ENV === "production" ? "info" : "debug";
}

function shouldLog(level: LogLevel): boolean {
  return LOG_LEVELS[level] >= LOG_LEVELS[getConfiguredLevel()];
}

function getContextFields(): Record<string, string | undefined> {
  try {
    const ctx = getTenantContext();
    if (!ctx) return {};
    if (ctx.kind === "request") {
      return {
        requestId: ctx.requestId,
        schoolId: ctx.schoolId,
        userId: ctx.userId,
      };
    }
    if (ctx.kind === "school") {
      return { schoolId: ctx.schoolId };
    }
    if (ctx.kind === "system") {
      return {
        systemReason: ctx.reason,
        ...(ctx.schoolId ? { schoolId: ctx.schoolId } : {}),
      };
    }
  } catch {
    // no context available
  }
  return {};
}

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

function formatMessage(
  level: LogLevel,
  message: string,
  extra?: Record<string, unknown>,
): string | object {
  const contextFields = getContextFields();
  const entry = {
    level,
    timestamp: new Date().toISOString(),
    message,
    ...contextFields,
    ...extra,
  };

  if (isProduction()) {
    return JSON.stringify(entry);
  }
  return entry;
}

function write(level: LogLevel, message: string, extra?: Record<string, unknown>): void {
  if (!shouldLog(level)) return;
  const formatted = formatMessage(level, message, extra);
  const output = typeof formatted === "string" ? formatted : JSON.stringify(formatted, null, 2);

  if (level === "error") {
    console.error(output);
  } else if (level === "warn") {
    console.warn(output);
  } else {
    console.log(output);
  }
}

export const logger = {
  debug(message: string, extra?: Record<string, unknown>): void {
    write("debug", message, extra);
  },
  info(message: string, extra?: Record<string, unknown>): void {
    write("info", message, extra);
  },
  warn(message: string, extra?: Record<string, unknown>): void {
    write("warn", message, extra);
  },
  error(message: string, extra?: Record<string, unknown>): void {
    write("error", message, extra);
  },
};
