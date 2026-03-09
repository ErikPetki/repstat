from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from threading import Lock
import logging
import time

logger = logging.getLogger(__name__)


@dataclass
class RateLimitResult:
    allowed: bool
    retry_after_seconds: int = 0


class SlidingWindowRateLimiter:
    """
    In-memory sliding-window limiter.
    Good baseline protection for brute-force attempts in a single-process deployment.
    """

    def __init__(self, max_attempts: int, window_seconds: int):
        self.max_attempts = max_attempts
        self.window = timedelta(seconds=window_seconds)
        self._events = defaultdict(deque)
        self._lock = Lock()

    def hit(self, key: str) -> RateLimitResult:
        now = datetime.now(timezone.utc)
        with self._lock:
            bucket = self._events[key]
            while bucket and now - bucket[0] > self.window:
                bucket.popleft()

            if len(bucket) >= self.max_attempts:
                retry_after = int((bucket[0] + self.window - now).total_seconds()) + 1
                return RateLimitResult(allowed=False, retry_after_seconds=max(retry_after, 1))

            bucket.append(now)
            return RateLimitResult(allowed=True)

    def reset(self, key: str) -> None:
        with self._lock:
            self._events.pop(key, None)


class RedisSlidingWindowRateLimiter:
    """
    Distributed sliding-window limiter backed by Redis sorted sets.
    Uses a Lua script for atomic check+insert semantics across instances.
    """

    _HIT_SCRIPT = """
local key = KEYS[1]
local seq_key = KEYS[2]
local now_ms = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local max_attempts = tonumber(ARGV[3])
local ttl_seconds = tonumber(ARGV[4])

redis.call('ZREMRANGEBYSCORE', key, 0, now_ms - window_ms)
local count = redis.call('ZCARD', key)
if count >= max_attempts then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retry = 1
  if oldest[2] then
    retry = math.floor((tonumber(oldest[2]) + window_ms - now_ms) / 1000) + 1
    if retry < 1 then retry = 1 end
  end
  redis.call('EXPIRE', key, ttl_seconds)
  redis.call('EXPIRE', seq_key, ttl_seconds)
  return {0, retry}
end

local seq = redis.call('INCR', seq_key)
local member = tostring(now_ms) .. '-' .. tostring(seq)
redis.call('ZADD', key, now_ms, member)
redis.call('EXPIRE', key, ttl_seconds)
redis.call('EXPIRE', seq_key, ttl_seconds)
return {1, 0}
"""

    def __init__(self, redis_client, max_attempts: int, window_seconds: int, prefix: str = "repstat:auth:rl"):
        self._redis = redis_client
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self.prefix = prefix

    def hit(self, key: str) -> RateLimitResult:
        now_ms = int(time.time() * 1000)
        window_ms = self.window_seconds * 1000
        ttl_seconds = self.window_seconds + 5
        bucket = f"{self.prefix}:{key}"
        seq_bucket = f"{bucket}:seq"
        allowed, retry_after = self._redis.eval(
            self._HIT_SCRIPT,
            2,
            bucket,
            seq_bucket,
            now_ms,
            window_ms,
            self.max_attempts,
            ttl_seconds,
        )
        return RateLimitResult(allowed=bool(allowed), retry_after_seconds=int(retry_after))

    def reset(self, key: str) -> None:
        bucket = f"{self.prefix}:{key}"
        seq_bucket = f"{bucket}:seq"
        self._redis.delete(bucket, seq_bucket)


def create_rate_limiter(
    *,
    backend: str,
    max_attempts: int,
    window_seconds: int,
    redis_url: str | None = None,
):
    backend_normalized = backend.strip().lower()
    if backend_normalized == "redis":
        if not redis_url:
            logger.warning("AUTH_RATE_LIMIT_BACKEND=redis but AUTH_RATE_LIMIT_REDIS_URL is missing; falling back to memory.")
            return SlidingWindowRateLimiter(max_attempts=max_attempts, window_seconds=window_seconds)
        try:
            from redis import Redis  # type: ignore

            redis_client = Redis.from_url(redis_url, decode_responses=True)
            redis_client.ping()
            return RedisSlidingWindowRateLimiter(
                redis_client=redis_client,
                max_attempts=max_attempts,
                window_seconds=window_seconds,
            )
        except Exception as error:
            logger.warning("Redis rate limiter init failed (%s); falling back to memory.", error)
            return SlidingWindowRateLimiter(max_attempts=max_attempts, window_seconds=window_seconds)

    return SlidingWindowRateLimiter(max_attempts=max_attempts, window_seconds=window_seconds)
