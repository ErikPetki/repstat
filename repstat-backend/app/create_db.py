# app/create_db.py

from app.db.base import Base
from app.db.session import engine

def init_db():
    print(">>> Creating tables in repstat.db ...")
    Base.metadata.create_all(bind=engine)
    print(">>> Done.")

if __name__ == "__main__":
    init_db()

