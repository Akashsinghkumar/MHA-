import Redis from 'ioredis';

let client = null;
let lastErrorLogged = false;

/**
 * Returns the shared Redis client when REDIS_URL is configured, otherwise null.
 */
export function getRedis() {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (!client) {
    client = new Redis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 3000,
      lazyConnect: true,
    });
    client.on('error', (err) => {
      if (!lastErrorLogged) {
        console.warn('[Redis] Connection warning:', err.message);
        lastErrorLogged = true;
      }
    });
    client.on('connect', () => {
      lastErrorLogged = false;
    });
  }
  return client;
}

export async function cacheGet(key) {
  const redis = getRedis();
  if (!redis) return null;
  try {
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function cacheSet(key, value, ttlSeconds = 120) {
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch {}
}

export async function cacheDelPattern(prefix = 'mha:*') {
  const redis = getRedis();
  if (!redis) return;
  try {
    const keys = await redis.keys(prefix);
    if (keys.length) await redis.del(...keys);
  } catch {}
}

export async function getRedisStatus() {
  const redis = getRedis();
  if (!redis) return 'not-configured';
  try {
    const pong = await redis.ping();
    return pong === 'PONG' ? 'connected' : 'disconnected';
  } catch {
    return 'disconnected';
  }
}
