import dotenv from 'dotenv';
import path from 'path';

dotenv.config({
  path: path.resolve(__dirname, '../../.env')
});

interface Config {
  server: {
    port: number;
    nodeEnv: string;
    apiPrefix: string;
  };
  cors: {
    origin: (string | RegExp)[];
  };
  database: {
    url: string;
  };
  contextToken: {
    publicKeyPem: string;
  };
  services: {
    profile: {
      url: string;
      timeout: number;
    };
    auth: {
      url: string;
      timeout: number;
    };
  };
}

const rawCorsOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(s => s.trim())
  : ['http://localhost:3000'];

const parsedCorsOrigins = rawCorsOrigins.map(origin => {
  if (origin.includes('*')) {
    const regex = new RegExp(
      '^' + origin.replace(/\./g, '\\.').replace('*', '([a-z0-9-]+)') + '$'
    );
    return regex;
  }
  return origin;
});

const config: Config = {
  server: {
    port: parseInt(process.env.PORT || '3002', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
    apiPrefix: process.env.API_PREFIX || '/api/v1',
  },
  cors: {
    origin: parsedCorsOrigins,
  },
  database: {
    url: process.env.DATABASE_URL || '',
  },
  contextToken: {
    publicKeyPem: process.env.CONTEXT_TOKEN_PUBLIC_KEY || '',
  },
  services: {
    profile: {
      url: process.env.PROFILE_SERVICE_URL || 'http://profile-service:3003',
      timeout: parseInt(process.env.PROFILE_SERVICE_TIMEOUT || '30000', 10),
    },
    auth: {
      url: process.env.AUTH_SERVICE_URL || 'http://auth-service:3001',
      timeout: parseInt(process.env.AUTH_SERVICE_TIMEOUT || '30000', 10),
    },
  },
};

export default config;
