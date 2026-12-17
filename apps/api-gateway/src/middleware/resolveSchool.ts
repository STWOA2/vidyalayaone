import { Request, Response, NextFunction } from 'express';
import axios from 'axios';
import { logger } from '@vidyalayaone/logger';
import config from '../config/config';

interface CacheEntry {
  schoolId: string;
  expiresAt: number;
}

const subdomainCache = new Map<string, CacheEntry>();

function getCachedSchoolId(subdomain: string): string | null {
  const entry = subdomainCache.get(subdomain);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    subdomainCache.delete(subdomain);
    return null;
  }
  return entry.schoolId;
}

function cacheSchoolId(subdomain: string, schoolId: string): void {
  subdomainCache.set(subdomain, {
    schoolId,
    expiresAt: Date.now() + config.subdomainCache.ttlMs,
  });
}

export function invalidateSubdomainCache(subdomain?: string): void {
  if (subdomain) {
    subdomainCache.delete(subdomain);
  } else {
    subdomainCache.clear();
  }
}

export async function resolveSchool(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const host = req.headers.host || '';

    if (host === 'vidyalayaone.com' || host === 'www.vidyalayaone.com') {
      req.headers['x-context'] = 'platform';
      next();
      return;
    }

    const subdomain = host.split('.')[0];

    if (!subdomain || subdomain === 'www' || subdomain === 'localhost' || host.startsWith('localhost')) {
      req.headers['x-context'] = 'platform';
      next();
      return;
    }

    req.headers['x-context'] = 'school';
    req.headers['x-subdomain'] = subdomain;

    const cached = getCachedSchoolId(subdomain);
    if (cached) {
      req.headers['x-school-id'] = cached;
      next();
      return;
    }

    try {
      const schoolResponse = await axios.get(
        `${config.services.school.url}/api/v1/school/get-by-subdomain/${subdomain}`,
        { timeout: config.services.school.timeout },
      );

      if (schoolResponse.data.success && schoolResponse.data.data.school.id) {
        const schoolId = schoolResponse.data.data.school.id;
        cacheSchoolId(subdomain, schoolId);
        req.headers['x-school-id'] = schoolId;
        logger.debug('School resolved', { subdomain, schoolId });
      } else {
        res.status(404).json({
          success: false,
          error: { message: 'School not found or inactive' },
          timestamp: new Date().toISOString(),
        });
        return;
      }
    } catch (schoolError) {
      logger.error('Failed to resolve school', {
        subdomain,
        error: schoolError instanceof Error ? schoolError.message : String(schoolError),
      });
      res.status(502).json({
        success: false,
        error: { message: 'Failed to resolve school information' },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    next();
  } catch (error) {
    logger.error('School resolution middleware error', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({
      success: false,
      error: { message: 'School resolution failed' },
      timestamp: new Date().toISOString(),
    });
    return;
  }
}
