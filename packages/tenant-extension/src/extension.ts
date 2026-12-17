import { Prisma } from "@prisma/client/extension";
import type { ModelClassification } from "./types.js";
import { getSchoolId, getTenantContext } from "./context.js";

export function tenantExtension(config: ModelClassification) {
  const scopedSet = new Set(config.scoped.map((m) => m.toLowerCase()));
  const globalSet = new Set(config.global.map((m) => m.toLowerCase()));
  const entityScopedSet = new Set(config.entityScoped.map((m) => m.toLowerCase()));

  function classifyModel(model: string | undefined): "scoped" | "global" | "entityScoped" {
    if (!model) return "scoped";
    const lower = model.toLowerCase();
    if (globalSet.has(lower)) return "global";
    if (entityScopedSet.has(lower)) return "entityScoped";
    if (scopedSet.has(lower)) return "scoped";
    throw new Error(
      `Model "${model}" is not classified in the tenant extension config. ` +
        `Add it to scoped, global, or entityScoped.`,
    );
  }

  const READ_OPS = new Set([
    "findUnique",
    "findUniqueOrThrow",
    "findFirst",
    "findFirstOrThrow",
    "findMany",
    "count",
    "aggregate",
    "groupBy",
  ]);
  const WRITE_OPS = new Set(["create", "createMany", "update", "updateMany", "upsert"]);
  const DELETE_OPS = new Set(["delete", "deleteMany"]);

  return Prisma.defineExtension({
    name: "tenant-isolation",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const classification = classifyModel(model);

          if (classification === "global") {
            return query(args);
          }

          const ctx = getTenantContext();
          if (!ctx) {
            throw new Error(
              `Tenant context not set for ${classification} model "${model}". ` +
                `Wrap the call in runAsSchool(), runAsSystem(), or request middleware.`,
            );
          }

          const schoolId = classification === "scoped" ? getSchoolId() : undefined;

          if (classification === "scoped" && schoolId) {
            const a = args as Record<string, any>;

            if (READ_OPS.has(operation)) {
              a.where = { ...a.where, schoolId };
            } else if (operation === "create") {
              a.data = { ...a.data, schoolId };
            } else if (operation === "createMany") {
              if (Array.isArray(a.data)) {
                a.data = a.data.map((d: Record<string, unknown>) => ({ ...d, schoolId }));
              } else {
                a.data = { ...a.data, schoolId };
              }
            } else if (operation === "upsert") {
              a.where = { ...a.where, schoolId };
              a.create = { ...a.create, schoolId };
            } else if (WRITE_OPS.has(operation)) {
              a.where = { ...a.where, schoolId };
            } else if (DELETE_OPS.has(operation)) {
              a.where = { ...a.where, schoolId };
            }
          }

          return query(args);
        },
      },
    },
  });
}
