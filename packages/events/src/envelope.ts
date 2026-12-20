import { z } from "zod";

export const EventEnvelopeSchema = z.object({
  eventId: z.string().uuid(),
  type: z.string().min(1),
  version: z.number().int().min(1),
  schoolId: z.string().uuid(),
  aggregateType: z.string().min(1),
  aggregateId: z.string().uuid(),
  aggregateSeq: z.number().int().min(1),
  occurredAt: z.string().datetime(),
  requestId: z.string().uuid(),
  payload: z.record(z.string(), z.unknown()),
});

export type EventEnvelope = z.infer<typeof EventEnvelopeSchema>;
