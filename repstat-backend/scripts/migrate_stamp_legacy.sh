#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
TARGET_REVISION="${1:-head}"

cd "${BACKEND_DIR}"

if [[ -x ".venv/bin/python" ]]; then
  PYTHON_BIN=".venv/bin/python"
else
  PYTHON_BIN="python3"
fi

echo "Ensuring alembic_version table exists..."
"${PYTHON_BIN}" -m alembic ensure_version

echo "Stamping database to revision: ${TARGET_REVISION}"
"${PYTHON_BIN}" -m alembic stamp "${TARGET_REVISION}"

echo "Stamp complete. Verify with scripts/migration_status.sh"
