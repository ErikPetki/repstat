# Operations Runbook

## Health Endpoints

- `GET /health/live`  
  Process liveness probe.
- `GET /health/ready`  
  Readiness probe with DB connectivity + current migration revision.

Use readiness for deployment gating and LB registration.

## Deployment Gate

Recommended pre-traffic command:

```bash
cd repstat-backend
./scripts/deploy_gate.sh
```

This performs:
1. `alembic upgrade head`
2. temporary app boot
3. `/health/ready` verification

## Suggested SLO Baseline

- API availability: `>= 99.9%` (5xx excluded from client/network failures)
- P95 response time:
  - read endpoints: `< 400ms`
  - write endpoints: `< 700ms`
- Auth endpoints error budget:
  - login non-429 failure rate `< 1%`

## Alerts (Minimum)

1. Availability
- 5xx rate > 2% for 5 minutes.

2. Latency
- P95 > 1.2s for 10 minutes.

3. Database
- readiness failures > 0 for 3 consecutive checks.

4. Migration drift
- `/health/ready` reports unexpected/empty `migration_revision` in Alembic-managed env.

5. Auth protection
- sudden 429 spike (possible brute-force campaign or config mismatch).

## Logging Notes

- Slow requests are logged when duration exceeds `API_SLOW_REQUEST_WARN_MS`.
- Response timing is exposed via `X-Response-Time-Ms` header.
