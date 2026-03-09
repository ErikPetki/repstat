#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
HOST="${1:-127.0.0.1}"
PORT="${2:-8099}"

cd "${BACKEND_DIR}"

if [[ -x ".venv/bin/python" ]]; then
  PYTHON_BIN=".venv/bin/python"
else
  PYTHON_BIN="python3"
fi

HAS_ALEMBIC="$("${PYTHON_BIN}" - <<'PY'
from sqlalchemy import inspect
from app.db.session import engine
print("1" if "alembic_version" in inspect(engine).get_table_names() else "0")
PY
)"

if [[ "${HAS_ALEMBIC}" == "0" ]]; then
  echo "Deploy gate aborted: legacy DB without alembic_version detected."
  echo "Run ./scripts/migrate_stamp_legacy.sh head (after schema verification), then retry."
  exit 2
fi

echo "== 1) Apply migrations =="
./scripts/migrate_upgrade_head.sh

echo "== 2) Start temporary API instance =="
"${PYTHON_BIN}" -m uvicorn app.main:app --host "${HOST}" --port "${PORT}" >/tmp/repstat-deploy-gate.log 2>&1 &
SERVER_PID=$!

cleanup() {
  if kill -0 "${SERVER_PID}" >/dev/null 2>&1; then
    kill "${SERVER_PID}" || true
  fi
}
trap cleanup EXIT

for _ in {1..40}; do
  if curl -fsS "http://${HOST}:${PORT}/health/live" >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

echo "== 3) Readiness check =="
curl -fsS "http://${HOST}:${PORT}/health/ready"
echo
echo "Deploy gate passed."
