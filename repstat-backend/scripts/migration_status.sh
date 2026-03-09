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

echo "== Alembic heads =="
"${PYTHON_BIN}" -m alembic heads
echo

echo "== Alembic current =="
"${PYTHON_BIN}" -m alembic current
echo

echo "== Alembic history (base -> head) =="
"${PYTHON_BIN}" -m alembic history -r base:head
