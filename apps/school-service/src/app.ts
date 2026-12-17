import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import config from './config/config';
import schoolRoutes from './routes/schoolRoutes';
import internalRoutes from './routes/internalRoutes';
import { getSchoolBySubdomain } from './controllers/getSchoolBySubdomain';
import { errorHandler, notFound, contextTokenMiddleware } from '@vidyalayaone/common-middleware';
import type { ErrorRequestHandler } from 'express';

const app: Application = express();

app.use(helmet());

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

if (config.server.nodeEnv === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    express.json({ limit: '10mb' })(req, res, next);
  } else {
    next();
  }
});

// Health check
app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    service: 'school-service',
    version: '1.0.0',
  });
});

// Public route: gateway resolveSchool calls this before auth
app.get(`${config.server.apiPrefix}/school/get-by-subdomain/:subdomain`, getSchoolBySubdomain);

// Context token middleware for all remaining routes
app.use(contextTokenMiddleware('school-service'));

// Protected routes
app.use(`${config.server.apiPrefix}/school`, schoolRoutes);

// Internal routes (service tokens verified by context token middleware above)
app.use(`${config.server.apiPrefix}/school/internal`, internalRoutes);

app.use(notFound);
app.use(errorHandler as ErrorRequestHandler);

export default app;
