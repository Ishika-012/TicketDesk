const { createClient } = require("redis");

const memoryStore = new Map();

let redisClient = null;
let redisConnecting = null;

// Create/reuse Redis Cloud client
const getRedisClient = async () => {
  if (!process.env.REDIS_URL) {
    console.warn("REDIS_URL is not configured.");
    return null;
  }

  // Already connected
  if (redisClient && redisClient.isReady) {
    return redisClient;
  }

  // If another request is already connecting, wait for it
  if (redisConnecting) {
    return redisConnecting;
  }

  redisConnecting = (async () => {
    try {
      // Create client only once
      if (!redisClient) {
        redisClient = createClient({
          url: process.env.REDIS_URL,
        });

        redisClient.on("error", (error) => {
          console.error("Redis Client Error:", error.message);
        });

        redisClient.on("connect", () => {
          console.log("Redis Cloud connecting...");
        });

        redisClient.on("ready", () => {
          console.log("Redis Cloud connected and ready");
        });

        redisClient.on("end", () => {
          console.warn("Redis Cloud connection ended");
        });
      }

      if (!redisClient.isOpen) {
        await redisClient.connect();
      }

      return redisClient;
    } catch (error) {
      console.error(
        "Redis Cloud connection failed:",
        error.message
      );

      return null;
    } finally {
      redisConnecting = null;
    }
  })();

  return redisConnecting;
};


// --------------------------------------------------
// MEMORY FALLBACK
// --------------------------------------------------

const normalizeKey = (key) => `ticketing:${String(key)}`;

const getMemoryEntry = (key) => {
  const entry = memoryStore.get(key);

  if (!entry) {
    return null;
  }

  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }

  return entry.value;
};

const setMemoryEntry = (key, value, ttlSeconds) => {
  memoryStore.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
};


// --------------------------------------------------
// SET VALUE
// --------------------------------------------------

const setValue = async (key, value, ttlSeconds) => {
  const normalizedKey = normalizeKey(key);
  const redis = await getRedisClient();

  if (redis && redis.isReady) {
    try {
      await redis.set(
        normalizedKey,
        JSON.stringify(value),
        {
          EX: ttlSeconds,
        }
      );

      return;
    } catch (error) {
      console.warn(
        "Redis write failed, falling back to memory store:",
        error.message
      );
    }
  }

  setMemoryEntry(normalizedKey, value, ttlSeconds);
};


// --------------------------------------------------
// GET VALUE
// --------------------------------------------------

const getValue = async (key) => {
  const normalizedKey = normalizeKey(key);
  const redis = await getRedisClient();

  if (redis && redis.isReady) {
    try {
      const raw = await redis.get(normalizedKey);

      if (!raw) {
        return null;
      }

      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    } catch (error) {
      console.warn(
        "Redis read failed, falling back to memory store:",
        error.message
      );
    }
  }

  return getMemoryEntry(normalizedKey);
};


// --------------------------------------------------
// DELETE VALUE
// --------------------------------------------------

const deleteValue = async (key) => {
  const normalizedKey = normalizeKey(key);
  const redis = await getRedisClient();

  if (redis && redis.isReady) {
    try {
      await redis.del(normalizedKey);
      return;
    } catch (error) {
      console.warn(
        "Redis delete failed, falling back to memory store:",
        error.message
      );
    }
  }

  memoryStore.delete(normalizedKey);
};


// --------------------------------------------------
// RATE LIMIT INCREMENT
// --------------------------------------------------

const incrementRateLimit = async (key, ttlSeconds) => {
  const normalizedKey = normalizeKey(key);
  const redis = await getRedisClient();

  if (redis && redis.isReady) {
    try {
      const count = await redis.incr(normalizedKey);

      // Set expiry only when the key is created
      if (count === 1) {
        await redis.expire(normalizedKey, ttlSeconds);
      }

      return count;
    } catch (error) {
      console.warn(
        "Redis rate-limit increment failed, falling back to memory store:",
        error.message
      );
    }
  }

  const current = Number(
    getMemoryEntry(normalizedKey) || 0
  );

  const nextValue = current + 1;

  setMemoryEntry(
    normalizedKey,
    nextValue,
    ttlSeconds
  );

  return nextValue;
};


// --------------------------------------------------
// GET RATE LIMIT
// --------------------------------------------------

const getRateLimit = async (key) => {
  const normalizedKey = normalizeKey(key);
  const redis = await getRedisClient();

  if (redis && redis.isReady) {
    try {
      const count = await redis.get(normalizedKey);

      return count ? Number(count) : 0;
    } catch (error) {
      console.warn(
        "Redis rate-limit read failed, falling back to memory store:",
        error.message
      );
    }
  }

  const current = getMemoryEntry(normalizedKey);

  return current ? Number(current) : 0;
};


module.exports = {
  setValue,
  getValue,
  deleteValue,
  incrementRateLimit,
  getRateLimit,
};