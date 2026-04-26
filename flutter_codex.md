# RepStat Flutter Újraírási Terv és Codex Prompt

Ez a dokumentum egy teljeskörű, szakmai és technikai útmutató a Codex (vagy bármely AI kódoló asszisztens) számára. A cél a jelenlegi `repstat-frontend` (Next.js/React) átírása egy modern, gyors, natív érzetű és **offline-first** (net nélkül is működő) Flutter alkalmazássá (mobil + web támogatással). A backend változatlan (Python FastAPI).

---

## 🤖 Kedves Codex (AI Asszisztens)!
A te feladatod a **RepStat** fitnesz/edzős alkalmazás Flutter alapú újraírásának lépésről-lépésre történő megvalósítása a `repstat-flutter` mappában. Kérlek, szigorúan kövesd az alábbi elveket és a technológiai stacket, hogy a végeredmény egy masszív, profi, és folyékony (fluid) felhasználói élményt nyújtó alkalmazás legyen.

### 🛠 Technológiai Stack és Architektúra (Szigorú ajánlás)
Mivel a felhasználó a legbiztonságosabb és leggyorsabb technológiákat szeretné mindenhová (Web és Mobil platformon is), a következőket kell használnod:

1. **Állapotkezelés (State Management):** `Riverpod` (flutter_riverpod) - Biztonságos, fordítási időben ellenőrzött, kiválóan skálázódik.
2. **Offline Adatbázis (Local Storage):** `Isar` vagy `Drift` (SQLite). Mivel a webes támogatás (WebAssembly) kritikus, a `Drift` lehet a legbiztonságosabb választás a web és mobil közötti kompatibilitás miatt (vagy a hivatalos `sqflite` ha egyszerűbbet akarsz, de a Drift robosztusabb).
3. **Hálózatkezelés:** `Dio` - interceptorokkal a token kezeléshez és az offline szinkronizációs logikához.
4. **Navigáció (Routing):** `GoRouter` - Elengedhetetlen a webes URL-ek megfelelő kezeléséhez és a deep linkeléshez.
5. **Animációk és UI:** Beépített Flutter animációk (`Hero`, `AnimatedSwitcher`, `AnimatedContainer`), valamint tiszta, Material 3 vagy egyedi Cupertino/Material kevert design (Fluid UI, haptikus visszajelzések).
6. **Statisztikák (Grafikonok):** `fl_chart` - A jelenlegi `recharts` funkcióinak (1RM, Volumen) gyönyörű, interaktív reprodukálására.
7. **Drag & Drop (Blokkok/Tervező):** `ReorderableListView` vagy `flutter_reorderable_list` a `dnd-kit` kiváltására.

### 📐 Programozói és Szakmai Edzős Szemlélet (Kritikus!)
Mielőtt kódolni kezdesz, vedd figyelembe az alábbi elveket a stabil workflow érdekében:
* **Offline-First Szinkronizáció:** Az edzőteremben gyakran rossz a net. Az alkalmazásnak azonnal (optimistic UI) mentenie kell az edzésadatokat (WorkoutSession, WorkoutSet) a lokális adatbázisba. A szinkronizációs motornak a háttérben kell felküldenie az adatokat a FastAPI backendnek (`/api/workouts`), amint van internet.
* **Adatmodellek Szétválasztása:** Ne használd ugyanazt a DTO-t (Data Transfer Object) a lokális adatbázishoz (Drift/Isar) és a hálózati API hívásokhoz (JSON). Készíts külön `LocalWorkoutEntity`-t és `ApiWorkoutDto`-t, majd írj köztük mappereket. Ez megvéd attól, ha az API változik, vagy ha az offline tárolás struktúrája más.
* **Fluid UI és Haptika:** Minden interakció (egy szett pipálása, súly beállítása) azonnali vizuális visszajelzést (színváltás, apró animáció) és haptikus visszajelzést (`HapticFeedback.lightImpact()`) igényel.
* **Témakezelés (Dark/Light):** Használj `ThemeExtension`-öket, hogy a színek (pl. "pihenőidő színe", "aktív szett színe") könnyen válthatóak legyenek sötét és világos mód között.

---

## 🛤 Lépésről-lépésre Megvalósítási Terv

Kérlek Codex, haladj szigorúan a következő fázisok szerint. **Ne kezdj bele a következő fázisba, amíg az előzőt nem teszteltük és nem stabil!**

### Fázis 1: Projekt Inicializálás és Alaparchitektúra (A te első lépésed!)
1. Hozd létre a `repstat-flutter` mappát a repó gyökerében: `flutter create --platforms web,android,ios repstat-flutter`.
2. Töröld az alapértelmezett kódokat, állítsd be a mappastruktúrát (Feature-First architecture: `lib/features/auth`, `lib/features/workout`, `lib/core/network`, `lib/core/database`).
3. Konfiguráld a `Riverpod`-ot, `GoRouter`-t és a Material 3 témát (készíts egy sötét és egy világos palettát).

### Fázis 2: Autentikáció és API Alapok
1. Hozd létre a `Dio` klienst. Implementáld a token alapú autentikációt (JWT mentése `flutter_secure_storage`-ba).
2. Építsd fel a Login és Register képernyőket. Fontos: A backend `OAuth2PasswordRequestForm`-ot (x-www-form-urlencoded) vár loginhoz, de JSON-t a regisztrációhoz!
3. Kezeld le az automatikus frissítést (token refresh interceptor) vagy kijelentkeztetést, ha a token lejár.

### Fázis 3: Offline-First Adatbázis és Szinkronizációs Motor
1. Állítsd be a lokális adatbázist (pl. Drift/SQLite). Készítsd el a táblákat az offline működéshez: `Exercises`, `WorkoutBlocks`, `WorkoutSessions`, `WorkoutSets`.
2. Hozz létre egy Szinkronizációs Servicet, ami bejelentkezéskor lekéri a legfrissebb gyakorlatokat, edzésterveket a backendről és elmenti lokálisan.
3. Készíts egy "Sync Queue" (Szinkronizációs sor) logikát: Ha a felhasználó offline hoz létre edzést, azt mentsd egy "pending_sync" flaggel, amit a hálózat visszatérésekor (pl. `connectivity_plus` csomaggal figyelve) küldj fel az API-nak.

### Fázis 4: Gyakorlatok és Dashboard (Keresés, Listázás)
1. Építsd meg a Dashboardot és a Gyakorlatok listáját. Mivel a felhasználó nem hozhat létre új gyakorlatot (pre-populated adatbázis), a cél egy ultra-gyors, lokális memóriából/DB-ből működő keresőmező és szűrés (izomcsoportok szerint).

### Fázis 5: Edzés Tervező és Blokkok (Drag & Drop)
1. Implementáld a WorkoutBlock kezelést (ami jelenleg a `repstat-frontend/app/blocks` alatt van).
2. Használj `ReorderableListView`-t az edzésnapok és gyakorlatok sorrendjének cseréléséhez. Cél a finom, akadásmentes (60fps/120fps) drag-and-drop élmény.

### Fázis 6: Az Edzés Rögzítése (Az App Szíve)
1. Készíts egy dedikált, aktív "Edzés Módot". Ennek a képernyőnek ébren kell tartania a telefont (`wakelock_plus` csomag).
2. Implementáld a szettek hozzáadását, befejezését (pipálás).
3. Beépített pihenőidő időzítő (timer), ami csipog/rezeg, ha lejárt a pihenő.
4. Itt kritikus az optimistic UI: Minden gombnyomás azonnal frissítse a Riverpod state-et és a lokális adatbázist.

### Fázis 7: Statisztikák és Grafikonok (fl_chart)
1. A backendtől kapott 1RM (Brzycki formula alapján) és Volumen adatokat jelenítsd meg `fl_chart` segítségével.
2. Tegyél be animált, letisztult grafikonokat (LineChart, BarChart), amik görgethetők és tapinthatók (tooltipekkel).

---
**Codex, kérlek erősítsd meg a felhasználó felé, amint készen állsz a Fázis 1 végrehajtására!**