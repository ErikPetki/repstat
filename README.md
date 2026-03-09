# RepStat - Edzésnapló Webalkalmazás

A RepStat egy Progressive Web App (PWA) edzésnapló, amely lehetővé teszi a felhasználók számára, hogy edzésterveket hozzanak létre, rögzítsék az elvégzett szetteket, és nyomon kövessék a fejlődésüket. A projekt egy FastAPI backendre és egy Next.js frontendre épül.

## Főbb Funkciók

- **Mobilbarát PWA:** Telepíthető a telefon kezdőképernyőjére, app-szerű élményt nyújtva.
- **Fókuszált Edzésnézet:** Egyszerre csak egy gyakorlatra koncentrál, nagy, könnyen kezelhető gombokkal, ideális edzés közbeni használatra.
- **Alap Adatbázis:** A rendszer alapból tartalmazza a leggyakoribb izomcsoportokat, gyakorlatokat és két népszerű edzéstervet (PPL, Arnold Split).
- **Előző Teljesítmény (History):** Edzés közben mutatja az adott gyakorlatnál legutóbb elért eredményeket.
- **Biztonságos Fiókkezelés:** JWT token alapú authentikáció és autorizáció.

---

## 🚀 Technológiai Stukktúra

- **Backend:**
  - **Framework:** FastAPI
  - **Adatbázis:** SQLAlchemy ORM, SQLite
  - **Szerver:** Uvicorn
- **Frontend:**
  - **Framework:** Next.js (App Router)
  - **Nyelv:** TypeScript
  - **Stílus:** Tailwind CSS
  - **PWA:** `@ducanh2912/next-pwa`
- **Deployment:**
  - **Konténerizáció:** Docker, Docker Compose
  - **Reverse Proxy & HTTPS:** Caddy

---

## 💻 1. Lokális Fejlesztés (Saját Gép)

A kód írása és a gyors tesztelés itt történik.

### Indítás

Két külön terminál ablakra van szükség.

**1. Backend indítása:**
```bash
# Lépj a backend mappába
cd repstat-backend

# (Ha szükséges) Virtuális környezet aktiválása
source venv/bin/activate

# Szerver indítása "hot-reload" módban
uvicorn app.main:app --reload
```

**2. Frontend indítása:**
```bash
# Lépj a frontend mappába
cd repstat-frontend

# Szerver indítása "hot-reload" módban
npm run dev
```

**3. `.env.local` beállítása:**
A `repstat-frontend` mappában hozz létre egy `.env.local` fájlt, hogy a frontend tudja, hol keresse a backendet:
```
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

### Adatbázis Törlése (Reset)
Ha tiszta lappal akarsz indulni (pl. újra akarod futtatni az alap adatfeltöltést):
1. Állítsd le a Backend terminált (`Ctrl+C`).
2. Töröld a fájlt: `rm repstat-backend/repstat.db`
3. Indítsd újra a Backendet.

### Biztonságos Startup Mód
- A backend alapértelmezetten **nem** futtat automatikus DB sync/seed lépéseket induláskor.
- Ha lokálisan kell automatikus inicializálás, add meg:
  - `STARTUP_DB_SYNC=true`
  - `RUN_DB_SEED_ON_BOOTSTRAP=true`
  - `DEV_SEED_ADMIN_USER=true`

### PostgreSQL Dev Profil (opcionális)
SQLite helyett lokális PostgreSQL fejlesztéshez:

```bash
docker compose -f docker-compose.dev.yml -f docker-compose.postgres.dev.yml up -d --build
```

Ebben a profilban a backend `DB_URL` automatikusan PostgreSQL-re áll.

### Alembic migrációk (ajánlott mód)
Sémaváltoztatásokhoz a production-safe útvonal:

```bash
cd repstat-backend

# Futtatás aktuális head-re
DB_URL=postgresql+psycopg://repstat:repstat@localhost:5432/repstat alembic upgrade head

# Új migráció létrehozása
alembic revision -m "describe change"
```

Megjegyzés: éles/staging környezetben a startup sync helyett mindig Alembic migrációval frissíts.

Részletes rollout és legacy stamp útmutató:
- [Backend migration playbook](/Users/erikpetki/Documents/Projektek/web/repstat/repstat-backend/MIGRATIONS.md)
- [Backend operations runbook](/Users/erikpetki/Documents/Projektek/web/repstat/repstat-backend/OPERATIONS.md)
- [End-to-end deploy rollout checklist](/Users/erikpetki/Documents/Projektek/web/repstat/DEPLOY_ROLLOUT.md)

---

## 🌍 2. Éles Szerver (VPS - repstat.fit)

Itt fut a publikus alkalmazás.

### Frissítés (Deploy)
Miután a lokális módosításokat feltöltötted Git-re (`git push`), így tudod élesíteni:

```bash
# 1. Belépés a szerverre
ssh erik@135.181.91.198

# 2. Belépés a projekt mappába
cd ~/apps/repstat

# 3. Kód frissítése
git pull origin add-project-overview-doc-2053880949419369410

# 4. Konténerek újraépítése és indítása
docker compose up -d --build
```

### Adatbázis Törlése a Szerveren (⚠️ VIGYÁZAT!)
Ez minden éles adatot töröl! Csak akkor használd, ha a `seeding` scriptet újra kell futtatni.

```bash
# 1. Belépés és a projekt mappa
ssh erik@135.181.91.198
cd ~/apps/repstat

# 2. Konténerek leállítása és a kötetek törlése
docker compose down -v

# 3. Biztonsági törlés (ha a fájl máshol lenne)
find . -name "repstat.db" -delete

# 4. Újraindítás
docker compose up -d
```







# local
git push origin restore-superset

# server
cd ~/apps/repstat
git checkout restore-superset
git pull origin restore-superset
docker compose up -d --build
docker compose ps
docker compose logs -f frontend

NEXT_PUBLIC_API_URL=http://<192.168.1.100>:8000
