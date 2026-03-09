from __future__ import annotations

import json

from sqlalchemy import inspect, text

from app.db.session import engine


def main() -> None:
    inspector = inspect(engine)
    tables = sorted(inspector.get_table_names())
    has_alembic_table = "alembic_version" in tables
    current_revision = None

    if has_alembic_table:
        with engine.connect() as conn:
            row = conn.execute(text("SELECT version_num FROM alembic_version LIMIT 1")).fetchone()
            if row is not None:
                current_revision = row[0]

    payload = {
        "database_url_driver": engine.url.drivername,
        "table_count": len(tables),
        "has_alembic_version": has_alembic_table,
        "current_revision": current_revision,
    }
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
