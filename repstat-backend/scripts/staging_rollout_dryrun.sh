#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

cd "${BACKEND_DIR}"

if [[ -x ".venv/bin/python" ]]; then
  PYTHON_BIN=".venv/bin/python"
else
  PYTHON_BIN="python3"
fi

echo "== Migration state =="
PYTHONPATH=. "${PYTHON_BIN}" scripts/check_migration_state.py
echo

HAS_ALEMBIC="$("${PYTHON_BIN}" - <<'PY'
from sqlalchemy import inspect
from app.db.session import engine
print("1" if "alembic_version" in inspect(engine).get_table_names() else "0")
PY
)"

if [[ "${HAS_ALEMBIC}" == "0" ]]; then
  echo "Legacy DB detected: no alembic_version table."
  echo "Decision point:"
  echo "1) If schema already matches current app: ./scripts/migrate_stamp_legacy.sh head"
  echo "2) Otherwise: create/adjust migration path before upgrade."
  exit 2
fi

echo "Alembic-managed DB detected. Running dry-run style checks..."
./scripts/migration_status.sh
echo
echo "Executing migration upgrade to head..."
./scripts/migrate_upgrade_head.sh
echo
echo "Post-upgrade status:"
./scripts/migration_status.sh
echo "Dry-run complete."
