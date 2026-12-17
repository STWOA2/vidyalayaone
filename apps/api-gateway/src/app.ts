import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import config from './config/config';
import { authenticate } from './middleware/authMiddleware';
import HealthCheckService from './services/healthCheck';
import ServiceRegistry from './services/serviceRegistry';
import { createServiceProxy } from './utils/proxyUtils';
import { resolveSchool } from './middleware/resolveSchool';
import { errorHandler, notFound } from '@vidyalayaone/common-middleware';
import { logger } from '@vidyalayaone/logger';
import type { ErrorRequestHandler } from 'express';
import { randomUUID } from 'crypto';

const app: Application = express();

// Trust ALB / reverse proxy so rate limiting sees real client IPs
app.set('trust proxy', 1);

// Security middleware
app.use(helmet());

// CORS configuration
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);

    const allowed = config.cors.origin.some(o => {
      if (o instanceof RegExp) return o.test(origin);
      return o === origin;
    });

    if (allowed) return callback(null, true);
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  optionsSuccessStatus: 200,
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  message: {
    success: false,
    error: { message: 'Too many requests, please try again later.' },
    timestamp: new Date().toISOString(),
  },
});
app.use(limiter);

// Logging middleware
if (config.server.nodeEnv === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Request ID propagation middleware
app.use((req, _res, next) => {
  const existingId = req.header('X-Request-ID');
  const requestId = existingId || randomUUID();
  (req as any).requestId = requestId;
  req.headers['x-request-id'] = requestId;
  next();
});

// Health check endpoints
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    service: 'api-gateway',
    version: '1.0.0',
  });
});

app.get('/health/services', async (_req: Request, res: Response) => {
  try {
    const healthStatuses = await HealthCheckService.checkAllServices();
    const allHealthy = healthStatuses.every(status => status.status === 'healthy');

    res.status(allHealthy ? 200 : 503).json({
      success: allHealthy,
      data: {
        gateway: 'healthy',
        services: healthStatuses,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { message: 'Health check failed' },
      timestamp: new Date().toISOString(),
    });
  }
});

// School resolution middleware (before service routing)
app.use(resolveSchool);

// Register service routes explicitly (no catch-all)
const services = ServiceRegistry.getAllServices();

logger.info('Registering gateway routes');

services.forEach(service => {
  if (service.routes.length > 0) {
    service.routes.forEach(route => {
      const fullPath = `${service.path}${route.path}`;

      if (route.isProtected) {
        if (route.method) {
          const method = route.method.toLowerCase() as 'get' | 'post' | 'put' | 'delete' | 'patch';
          app[method](fullPath, authenticate, createServiceProxy(service));
        } else {
          app.use(fullPath, authenticate, createServiceProxy(service));
        }
      } else {
        if (route.method) {
          const method = route.method.toLowerCase() as 'get' | 'post' | 'put' | 'delete' | 'patch';
          app[method](fullPath, createServiceProxy(service));
        } else {
          app.use(fullPath, createServiceProxy(service));
        }
      }
    });
  } else {
    // Services with no explicit routes use their default protection level
    if (service.isProtected) {
      app.use(service.path, authenticate, createServiceProxy(service));
    } else {
      app.use(service.path, createServiceProxy(service));
    }
  }
});

logger.info('Gateway route registration complete');

// 404 handler — any route not in the registry gets a 404
app.use(notFound);

// Global error handler
app.use(errorHandler as ErrorRequestHandler);

export default app;
