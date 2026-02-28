import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex items-center justify-center px-4">
      <main className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-8 space-y-5">
        <p className="text-xs uppercase tracking-wide text-emerald-400">RepStat</p>
        <h1 className="text-2xl font-bold">Edzésnapló és tervezés egy helyen</h1>
        <p className="text-slate-300 text-sm">
          Jelentkezz be, vagy hozz létre új fiókot a dashboard, blokkok és gyakorlatok kezeléséhez.
        </p>

        <div className="grid gap-3">
          <Link
            href="/login"
            className="w-full text-center px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold hover:bg-emerald-400 transition"
          >
            Bejelentkezés
          </Link>
          <Link
            href="/register"
            className="w-full text-center px-4 py-2 rounded-lg border border-slate-700 text-slate-100 hover:bg-slate-800 transition"
          >
            Regisztráció
          </Link>
          <Link
            href="/dashboard"
            className="w-full text-center px-4 py-2 rounded-lg border border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 transition"
          >
            Tovább a dashboardra (ha már be vagy lépve)
          </Link>
        </div>
      </main>
    </div>
  );
}
