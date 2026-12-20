import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import config from './config/config';
import profileRoutes from './routes/profileRoutes';
import internalRoutes from './routes/internalRoutes';
import { createStudentApplication } from './controllers/createStudentApplication';
import { errorHandler, notFound, contextTokenMiddleware } from '@noviq/common-middleware';
import { runAsSchool } from '@noviq/tenant-extension';
import { logger } from '@noviq/logger';
import type { ErrorRequestHandler } from 'express';

const app: Application = express();

// Requests come through the api-gateway, which sets X-Forwarded-For to the client's IP. Trusting that one
// hop makes req.ip the client's address, so the rate limits count per user instead of all users together.
app.set('trust proxy', 1);

app.use(helmet());

app.use(cors({
  origin: config.cors.origin,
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
    express.json({ limit: '10mb' })(req, res, (err) => {
      if (err) return next(err);
      express.urlencoded({ extended: true, limit: '10mb' })(req, res, next);
    });
  } else {
    next();
  }
});

app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({
    status: 'healthy',
    service: 'profile-service',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Public route — no context token required. The gateway resolves the school from the subdomain and sets
// x-school-id; scoped models (Guardian, StudentGuardian, Document) need that school as tenant context.
const publicSchoolContext = (req: Request, res: Response, next: NextFunction) => {
  const schoolId = req.headers['x-school-id'] as string | undefined;
  if (!schoolId) {
    res.status(400).json({
      success: false,
      error: { message: 'School not found. Please ensure you are accessing the correct school portal.' },
      timestamp: new Date().toISOString(),
    });
    return;
  }
  runAsSchool(schoolId, () => next());
};

app.post(
  `${config.server.apiPrefix}/profile/students/apply`,
  publicSchoolContext,
  createStudentApplication,
);

app.use(
  `${config.server.apiPrefix}/profile`,
  contextTokenMiddleware('profile-service'),
  profileRoutes,
);

app.use(
  `${config.server.apiPrefix}/internal`,
  contextTokenMiddleware('profile-service'),
  internalRoutes,
);

app.use(notFound);
app.use(errorHandler as ErrorRequestHandler);

export default app;
