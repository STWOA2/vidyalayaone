import { AsyncLocalStorage } from "node:async_hooks";
import type { TenantContext, RequestContext } from "./types.js";

const store = new AsyncLocalStorage<TenantContext>();

export function getSchoolId(): string {
  const ctx = store.getStore();
  if (!ctx) {
    throw new Error("Tenant context not set — cannot determine schoolId");
  }
  if (ctx.kind === "system" && !ctx.schoolId) {
    throw new Error("System context has no schoolId — use runAsSchool for scoped queries");
  }
  if (ctx.kind === "system") return ctx.schoolId!;
  return ctx.schoolId;
}

export function getRequestContext(): RequestContext {
  const ctx = store.getStore();
  if (!ctx || ctx.kind !== "request") {
    throw new Error("Request context not available — only accessible inside request middleware");
  }
  return ctx;
}

export function getTenantContext(): TenantContext | undefined {
  return store.getStore();
}

export function runAsSchool<T>(schoolId: string, fn: () => T): T {
  return store.run({ kind: "school", schoolId }, fn);
}

export function runAsSystem<T>(reason: string, fn: () => T): T {
  return store.run({ kind: "system", reason }, fn);
}

export function runAsSystemWithSchool<T>(reason: string, schoolId: string, fn: () => T): T {
  return store.run({ kind: "system", reason, schoolId }, fn);
}

export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T {
  return store.run({ ...context, kind: "request" }, fn);
}
