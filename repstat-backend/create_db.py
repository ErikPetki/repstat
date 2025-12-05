from app.db.session import engine
from app.db.base import Base

print("Adatbázis táblák létrehozása...")
Base.metadata.create_all(bind=engine)
print("Kész ✅")
