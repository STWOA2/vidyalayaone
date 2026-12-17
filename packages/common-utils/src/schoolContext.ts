import { getSchoolId, getTenantContext } from "@vidyalayaone/tenant-extension";

export function getSchoolContext() {
  const ctx = getTenantContext();
  if (!ctx) {
    return { context: "platform" as const, subdomain: null, schoolId: null };
  }

  const schoolId = (() => {
    try {
      return getSchoolId();
    } catch {
      return null;
    }
  })();

  return {
    context: schoolId ? ("school" as const) : ("platform" as const),
    subdomain: null,
    schoolId,
  };
}
