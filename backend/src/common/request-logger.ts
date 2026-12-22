import type { NextFunction, Request, Response } from 'express';

// Writes one concise line per HTTP request (e.g. "GET /posts 200 14ms").
// Never logs request bodies or Authorization headers so passwords and tokens stay secret.
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const startedAt = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - startedAt;
    const path = req.originalUrl.split('?')[0];
    console.log(`${req.method} ${path} ${res.statusCode} ${ms}ms`);
  });
  next();
}
