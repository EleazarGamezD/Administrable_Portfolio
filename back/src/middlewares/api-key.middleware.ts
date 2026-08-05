import type { Request, Response, NextFunction } from 'express';

import { env } from '../config/env.js';
import { verifyAdminToken } from '../utils/jwt.js';

/**
 * Authorizes write requests made by either trusted server automation with the
 * API key or an authenticated administrator using the browser session token.
 */
export function requireApiKey(req: Request, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  const isPublicMethod = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';

  if (isPublicMethod) {
    return next();
  }

  const apiKey = req.header('x-api-key');

  if (apiKey && apiKey === env.adminApiKey) {
    return next();
  }

  const authorizationHeader = req.header('authorization');
  if (authorizationHeader?.startsWith('Bearer ')) {
    try {
      verifyAdminToken(authorizationHeader.slice('Bearer '.length).trim());
      return next();
    } catch {
      // Fall through to the shared unauthorized response.
    }
  }

  return res.status(401).json({
    message: 'Valid x-api-key or admin Bearer token required.',
  });
}
