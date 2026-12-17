export interface RequestContext {
  userId: string;
  schoolId: string;
  role: string;
  requestId: string;
  permissions: string[];
}

export interface SystemContext {
  kind: "system";
  reason: string;
  schoolId?: string;
}

export interface SchoolContext {
  kind: "school";
  schoolId: string;
}

export type TenantContext = (RequestContext & { kind: "request" }) | SchoolContext | SystemContext;

export interface ModelClassification {
  scoped: string[];
  global: string[];
  entityScoped: string[];
}
