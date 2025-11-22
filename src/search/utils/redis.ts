import IORedis from 'ioredis';

let client: IORedis | null = null;

export function getRedis(): IORedis | null {
  if (client) return client;

  const url = process.env.REDIS_URL;
  const host = process.env.REDIS_HOST || '127.0.0.1';
  const port = parseInt(process.env.REDIS_PORT || '6379', 10);
  const password = process.env.REDIS_PASSWORD;
  const connectTimeout = parseInt(
    process.env.REDIS_CONNECT_TIMEOUT_MS || '300',
    10,
  );

  try {
    const baseOptions = {
      lazyConnect: true,
      enableOfflineQueue: false, // fail fast
      maxRetriesPerRequest: 0, // no retries
      connectTimeout,
      retryStrategy: () => null as unknown as number, // no reconnect
    } as const;

    client = url
      ? new IORedis(url, baseOptions)
      : new IORedis({ host, port, password, ...baseOptions });

    // best-effort connect
    client.on('error', () => {
      // noop
    });

    // try connect (non-blocking)
    void client.connect().catch(() => {});

    return client;
  } catch {
    client = null;
    return null;
  }
}

function promiseWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('redis-timeout')), ms);
    promise
      .then((v) => resolve(v))
      .catch((e) => reject(e instanceof Error ? e : new Error(String(e))))
      .finally(() => clearTimeout(timer));
  });
}

export async function redisGet(key: string): Promise<string | null> {
  const r = getRedis();
  if (!r) return null;
  try {
    const timeoutMs = parseInt(process.env.REDIS_GET_TIMEOUT_MS || '75', 10);
    return await promiseWithTimeout(r.get(key), timeoutMs);
  } catch {
    return null;
  }
}

export async function redisSetEx(
  key: string,
  ttlSeconds: number,
  value: string,
): Promise<void> {
  const r = getRedis();
  if (!r) return;
  try {
    const timeoutMs = parseInt(process.env.REDIS_SET_TIMEOUT_MS || '100', 10);
    await promiseWithTimeout(r.set(key, value, 'EX', ttlSeconds), timeoutMs);
  } catch {
    console.warn(`Failed to set redis key ${key}: ${value}`);
  }
}
