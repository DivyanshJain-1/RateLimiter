import time
import math
from typing import Dict
from fastapi import Request

class RateLimitException(Exception):
    def __init__(self, headers: dict, body: dict):
        self.headers = headers
        self.body = body

class BucketState:
    def __init__(self, capacity: float):
        self.tokens = capacity
        self.last_refill = time.time() * 1000

class TokenBucketLimiter:
    def __init__(self, capacity: int, refill_rate_per_sec: float):
        self.capacity = capacity
        self.refill_rate_per_sec = refill_rate_per_sec
        self.buckets: Dict[str, BucketState] = {}

    def _refill(self, bucket: BucketState, now: float):
        elapsed_sec = (now - bucket.last_refill) / 1000.0
        refill_amount = elapsed_sec * self.refill_rate_per_sec
        bucket.tokens = min(float(self.capacity), bucket.tokens + refill_amount)
        bucket.last_refill = now

    def consume(self, key: str, cost: int = 1):
        now = time.time() * 1000
        if key not in self.buckets:
            self.buckets[key] = BucketState(self.capacity)
            self.buckets[key].last_refill = now
        
        bucket = self.buckets[key]
        self._refill(bucket, now)
        
        if bucket.tokens >= cost:
            bucket.tokens -= cost
            return {"allowed": True, "remaining": math.floor(bucket.tokens), "retryAfterMs": 0}
        
        deficit = cost - bucket.tokens
        retry_after_ms = math.ceil((deficit / self.refill_rate_per_sec) * 1000)
        return {"allowed": False, "remaining": 0, "retryAfterMs": retry_after_ms}

def rate_limit(capacity: int, refill_rate_per_sec: float):
    limiter = TokenBucketLimiter(capacity, refill_rate_per_sec)
    
    async def dependency(request: Request):
        key = request.client.host
        result = limiter.consume(key, 1)
        
        headers = {
            "X-RateLimit-Limit": str(capacity),
            "X-RateLimit-Remaining": str(result["remaining"])
        }
        
        if not result["allowed"]:
            headers["Retry-After"] = str(math.ceil(result["retryAfterMs"] / 1000))
            body = {
                "error": "Too many requests",
                "retryAfterMs": result["retryAfterMs"]
            }
            raise RateLimitException(headers=headers, body=body)
            
        request.state.rate_limit_headers = headers
        return result
        
    return dependency
