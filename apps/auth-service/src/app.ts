import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import config from './config/config';
import authRoutes from './routes/authRoutes';
import internalRoutes from './routes/internalRoutes';
import { authRequestContext } from './middleware/authTenantContext';
import { errorHandler, notFound, contextTokenMiddleware } from '@noviq/common-middleware';
import { logger } from '@noviq/logger';
import type { ErrorRequestHandler } from 'express';

const app: Application = express();

// Requests come through the api-gateway, which sets X-Forwarded-For to the client's IP. Trusting that one
// hop makes req.ip the client's address, so the rate limits count per user instead of all users together.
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

// Logging middleware
if (config.server.nodeEnv === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Body parsing for mutation requests
app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    express.json({ limit: '10mb' })(req, res, next);
  } else {
    next();
  }
});

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    service: 'auth-service',
    version: '1.0.0',
  });
});

// Auth routes: protected ones carry a gateway context token (verified -> req.claims);
// public ones (login, register, OTP...) get their tenant context from gateway headers.
app.use(`${config.server.apiPrefix}/auth`, authRequestContext, authRoutes);

// Internal routes (service-subject token verified by context token middleware)
app.use(`${config.server.apiPrefix}/internal`, contextTokenMiddleware('auth-service'), internalRoutes);

// 404 handler
app.use(notFound);

// Global error handler
app.use(errorHandler as ErrorRequestHandler);

export default app;
