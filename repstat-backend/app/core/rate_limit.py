from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from threading import Lock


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
