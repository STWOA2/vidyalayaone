import { createProxyMiddleware } from 'http-proxy-middleware';
import { ServiceConfig } from '../services/serviceRegistry';
import { logger } from '@noviq/logger';

export function createServiceProxy(service: ServiceConfig) {
  return createProxyMiddleware({
    target: service.url,
    changeOrigin: true,
    timeout: service.timeout,
    pathRewrite: (path: string, req: any) => {
      return req.originalUrl;
    },
    on: {
      proxyReq: (proxyReq: any, req: any, _res: any) => {
        // Forward context token (set by authenticate middleware)
        if (req.headers['x-context-token']) {
          proxyReq.setHeader('X-Context-Token', req.headers['x-context-token']);
        }

        // The client's IP (req.ip honours the gateway's own trust proxy setting). Replaces any
        // X-Forwarded-For the client sent, so services can rate-limit per user rather than per gateway.
        if (req.ip) {
          proxyReq.setHeader('X-Forwarded-For', req.ip);
        }

        // Forward request ID
        if (req.requestId) {
          proxyReq.setHeader('X-Request-ID', req.requestId);
        } else if (req.headers['x-request-id']) {
          proxyReq.setHeader('X-Request-ID', req.headers['x-request-id'] as string);
        }

        if (process.env.NODE_ENV === 'development') {
          logger.debug('Proxying request', {
            method: req.method,
            from: req.originalUrl,
            to: `${service.url}${req.originalUrl}`,
          });
        }
      },
      error: (err: Error, _req: any, res: any) => {
        logger.error('Proxy error', {
          service: service.name,
          error: err.message,
        });
        if (!res.headersSent) {
          res.status(503).json({
            success: false,
            error: {
              message: `${service.name} temporarily unavailable`,
            },
            timestamp: new Date().toISOString(),
          });
        }
      }
    }
  });
}
