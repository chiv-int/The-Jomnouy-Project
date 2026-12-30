// Validates required environment variables at startup so misconfiguration fails fast.
const DEFAULT_PORT = 3000;
const DEFAULT_AUTH_RATE_LIMIT = 5;
const DEFAULT_MAX_IMAGE_MB = 5;
const DEFAULT_MAX_POST_IMAGES = 5;
const DEFAULT_MAX_COMMENT_IMAGES = 3;

function parseEnvBoolean(
  name: string,
  value: unknown,
  defaultValue: 'true' | 'false',
): 'true' | 'false' {
  if (value === undefined || value === '') return defaultValue;
  if (typeof value !== 'string' && typeof value !== 'boolean') {
    throw new Error(`${name} must be true, false, 1, or 0`);
  }
  const normalized =
    typeof value === 'boolean' ? String(value) : value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return 'true';
  if (normalized === 'false' || normalized === '0') return 'false';
  throw new Error(`${name} must be true, false, 1, or 0`);
}

export function validateEnv(config: Record<string, unknown>) {
  const databaseUrl = config.DATABASE_URL;
  if (typeof databaseUrl !== 'string' || !databaseUrl.trim()) {
    throw new Error('DATABASE_URL must be set in .env');
  }

  const jwtSecret = config.JWT_SECRET;
  if (typeof jwtSecret !== 'string' || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be set and at least 32 characters long');
  }

  const rawPort = config.PORT;
  const port =
    rawPort === undefined || rawPort === '' ? DEFAULT_PORT : Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid integer between 1 and 65535');
  }

  const rawRateLimit = config.AUTH_RATE_LIMIT;
  const authRateLimit =
    rawRateLimit === undefined || rawRateLimit === ''
      ? DEFAULT_AUTH_RATE_LIMIT
      : Number(rawRateLimit);
  if (!Number.isInteger(authRateLimit) || authRateLimit < 1) {
    throw new Error('AUTH_RATE_LIMIT must be a positive integer');
  }

  const trustProxy = parseEnvBoolean('TRUST_PROXY', config.TRUST_PROXY, 'false');
  const swaggerEnabled = parseEnvBoolean(
    'SWAGGER_ENABLED',
    config.SWAGGER_ENABLED,
    'true',
  );

  const rawMaxImageMb = config.MAX_IMAGE_MB;
  const maxImageMb =
    rawMaxImageMb === undefined || rawMaxImageMb === ''
      ? DEFAULT_MAX_IMAGE_MB
      : Number(rawMaxImageMb);
  if (!Number.isInteger(maxImageMb) || maxImageMb < 1 || maxImageMb > 20) {
    throw new Error('MAX_IMAGE_MB must be a valid integer between 1 and 20');
  }

  const rawMaxPostImages = config.MAX_POST_IMAGES;
  const maxPostImages =
    rawMaxPostImages === undefined || rawMaxPostImages === ''
      ? DEFAULT_MAX_POST_IMAGES
      : Number(rawMaxPostImages);
  if (
    !Number.isInteger(maxPostImages) ||
    maxPostImages < 1 ||
    maxPostImages > 10
  ) {
    throw new Error('MAX_POST_IMAGES must be a valid integer between 1 and 10');
  }

  const rawMaxCommentImages = config.MAX_COMMENT_IMAGES;
  const maxCommentImages =
    rawMaxCommentImages === undefined || rawMaxCommentImages === ''
      ? DEFAULT_MAX_COMMENT_IMAGES
      : Number(rawMaxCommentImages);
  if (
    !Number.isInteger(maxCommentImages) ||
    maxCommentImages < 1 ||
    maxCommentImages > 10
  ) {
    throw new Error(
      'MAX_COMMENT_IMAGES must be a valid integer between 1 and 10',
    );
  }

  return {
    ...config,
    PORT: port,
    WEB_ORIGIN:
      typeof config.WEB_ORIGIN === 'string' && config.WEB_ORIGIN.trim()
        ? config.WEB_ORIGIN.trim()
        : 'http://localhost:5173',
    AUTH_RATE_LIMIT: authRateLimit,
    TRUST_PROXY: trustProxy,
    SWAGGER_ENABLED: swaggerEnabled,
    MAX_IMAGE_MB: maxImageMb,
    MAX_POST_IMAGES: maxPostImages,
    MAX_COMMENT_IMAGES: maxCommentImages,
    UPLOAD_DIR:
      typeof config.UPLOAD_DIR === 'string' && config.UPLOAD_DIR.trim()
        ? config.UPLOAD_DIR.trim()
        : 'uploads',
  };
}
