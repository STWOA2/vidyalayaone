-- Parents can now view their children's timetable (PARENT default role, packages/common-utils/src/defaultRoles.ts).
-- Schools approved earlier already have a PARENT role, which is not re-seeded, so add the permission to it here.
UPDATE "roles"
SET "permissions" = array_append("permissions", 'class.view_timetable'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "name" = 'PARENT'
  AND NOT ('class.view_timetable' = ANY("permissions"));
