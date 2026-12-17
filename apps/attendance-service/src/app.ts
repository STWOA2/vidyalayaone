import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import config from './config/config';
import { errorHandler, notFound, contextTokenMiddleware } from '@vidyalayaone/common-middleware';
import attendanceRoutes from './routes/attendanceRoutes';
import type { ErrorRequestHandler } from 'express';

const app: Application = express();

app.use(helmet());

app.use(cors({
  origin: config.cors.origin,
  credentials: true,
  optionsSuccessStatus: 200,
}));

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
    service: 'attendance-service',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

app.use(contextTokenMiddleware('attendance-service'));

app.use(`${config.server.apiPrefix}/attendance`, attendanceRoutes);

app.use(notFound);

app.use(errorHandler as ErrorRequestHandler);

export default app;
