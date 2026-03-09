# Deployment Rollout Checklist

This checklist is designed for safe, repeatable staging/production deployment.

## 0) Preconditions

- New image/build is already available.
- Database backup/snapshot exists.
- `AUTH_SECRET_KEY` is set and stable.
- `STARTUP_DB_SYNC=false` and `RUN_DB_SEED_ON_BOOTSTRAP=false` in non-dev envs.

---

## 1) Staging Rollout (Recommended first)

### 1.1 Enter backend workspace

```bash
cd repstat-backend
```

### 1.2 Check migration state

```bash
./scripts/migration_status.sh
./scripts/staging_rollout_dryrun.sh
```

If dryrun exits with legacy message, decide:

```bash
# Only if schema is already equivalent to current app
./scripts/migrate_stamp_legacy.sh head
```

Then rerun:

```bash
./scripts/staging_rollout_dryrun.sh
```

### 1.3 Apply deployment gate

```bash
./scripts/deploy_gate.sh
```

### 1.4 Smoke checks

- Login flow
- Planner create/edit/delete
- Workout logging
- Statistics page load
- `/health/ready` returns `status=ready`

---

## 2) Production Rollout (VPS + Docker Compose)

## 2.1 SSH + update code

```bash
ssh <user>@<host>
cd <repo_root>
git pull
```

## 2.2 Backup DB

SQLite example:

```bash
cp repstat-backend/repstat.db "repstat-backend/repstat.db.bak.$(date +%Y%m%d%H%M%S)"
```

Postgres example:

```bash
pg_dump "$DB_URL" > "repstat-backup-$(date +%Y%m%d%H%M%S).sql"
```

## 2.3 Run backend migration gate

```bash
cd repstat-backend
./scripts/migration_status.sh
./scripts/staging_rollout_dryrun.sh || true
./scripts/migrate_upgrade_head.sh
```

If DB is legacy and confirmed schema-compatible:

```bash
./scripts/migrate_stamp_legacy.sh head
./scripts/migrate_upgrade_head.sh
```

## 2.4 Rebuild and restart services

```bash
cd ..
docker compose up -d --build
```

## 2.5 Post-deploy verification

```bash
curl -fsS https://<your-domain>/health/live
curl -fsS https://<your-domain>/health/ready
```

Check:
- no repeated 5xx spikes
- no unexpected login failures
- normal latency profile

---

## 3) CI/CD Pipeline Variant

In CI backend job:

```bash
pip install -r requirements.txt
APP_ENV=test DB_URL=sqlite:///./ci.db alembic upgrade head
PYTHONPATH=. pytest -q
```

In deploy stage (production DB URL in secret):

```bash
DB_URL="$PROD_DB_URL" ./scripts/migrate_upgrade_head.sh
```

Only after successful migration:

```bash
docker compose up -d --build
```

---

## 4) Rollback Strategy

1. Prefer forward-fix migration.
2. If immediate rollback required:
   - redeploy previous app image
   - restore DB backup/snapshot
3. Use `alembic downgrade` only if downgrade path is tested in staging.

---

## 5) Fast Incident Triage

1. `curl /health/ready` fails:
   - check DB availability
   - check migration revision mismatch
2. Login failures jump:
   - verify `AUTH_SECRET_KEY` consistency across instances
   - verify Redis availability if `AUTH_RATE_LIMIT_BACKEND=redis`
3. Latency spike:
   - inspect slow-request logs
   - inspect DB load and lock behavior
