# Database Migrations Playbook

This document describes the production-safe migration flow for RepStat.

## 1. Pre-deploy checks

Run on the target environment (staging/prod):

```bash
cd repstat-backend
./scripts/migration_status.sh
```

Expectations:
- A single head is listed.
- `current` is either already at head, or behind by known revisions.

## 2. Regular deploy migration

When the database already has `alembic_version` and uses Alembic:

```bash
cd repstat-backend
./scripts/migrate_upgrade_head.sh
```

Then verify:

```bash
./scripts/migration_status.sh
```

## 3. Legacy database onboarding (no alembic_version yet)

Use this only once for old databases that already contain tables created outside Alembic.

### 3.1 Backup first

Always create a DB backup/snapshot before stamping.

### 3.2 Stamp to current known schema

If the DB matches current application schema:

```bash
cd repstat-backend
./scripts/migrate_stamp_legacy.sh head
```

This does **not** execute DDL. It only marks the DB at a revision.

### 3.3 Upgrade from there

For future versions, use normal upgrades:

```bash
./scripts/migrate_upgrade_head.sh
```

## 4. Rollback policy

- Prefer forward-fix migrations.
- Use `alembic downgrade` only with tested rollback steps and validated data impact.
- Always test downgrade in staging before production use.

## 5. Safety rules

- Do not rely on startup auto-sync in production.
- Keep `STARTUP_DB_SYNC=false` and `RUN_DB_SEED_ON_BOOTSTRAP=false` in non-dev environments.
- Apply migrations explicitly during deployment.
