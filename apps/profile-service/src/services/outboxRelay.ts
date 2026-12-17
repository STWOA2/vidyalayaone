import axios from 'axios';
import config from '../config/config';
import DatabaseService from './database';
import { logger } from '@vidyalayaone/logger';


const BATCH_SIZE = 50;
const POLL_INTERVAL_MS = 5_000;

interface OutboxEvent {
  id: string;
  aggregateId: string;
  eventType: string;
  payload: any;
  createdAt: Date;
}

const EVENT_ROUTES: Record<string, string> = {
  'student.accepted': `${config.services.auth.url}/api/v1/internal/events`,
};

async function relayBatch(): Promise<number> {
  const { prisma } = DatabaseService;

  const events = await prisma.outboxEvent.findMany({
    where: { published: false },
    orderBy: { createdAt: 'asc' },
    take: BATCH_SIZE,
  });

  if (events.length === 0) return 0;

  let delivered = 0;

  for (const event of events) {
    const targetUrl = EVENT_ROUTES[event.eventType];
    if (!targetUrl) {
      logger.warn('No route configured for event type', { eventType: event.eventType, eventId: event.id });
      continue;
    }

    try {
      await axios.post(targetUrl, {
        id: event.id,
        eventType: event.eventType,
        payload: event.payload,
      }, {
        timeout: 10_000,
        headers: { 'Content-Type': 'application/json' },
      });

      await prisma.outboxEvent.update({
        where: { id: event.id },
        data: { published: true, publishedAt: new Date() },
      });

      delivered++;
    } catch (error) {
      logger.error('Failed to deliver outbox event', {
        eventId: event.id,
        eventType: event.eventType,
        error,
      });
    }
  }

  return delivered;
}

let running = false;
let timer: ReturnType<typeof setInterval> | null = null;

export function startOutboxRelay(): void {
  if (running) return;
  running = true;

  logger.info('Outbox relay started', { pollIntervalMs: POLL_INTERVAL_MS });

  timer = setInterval(async () => {
    try {
      const count = await relayBatch();
      if (count > 0) {
        logger.info('Outbox relay delivered events', { count });
      }
    } catch (error) {
      logger.error('Outbox relay poll error', { error });
    }
  }, POLL_INTERVAL_MS);
}

export function stopOutboxRelay(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  running = false;
  logger.info('Outbox relay stopped');
}
