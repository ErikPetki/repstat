"use client";

import Link from "next/link";
import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { API_URL } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          username: email.trim().toLowerCase(),
          password: password,
        }),
      });

      if (!res.ok) {
        let message = "Sikertelen bejelentkezés.";
        try {
          const body = await res.json();
          if (typeof body?.detail === "string") {
            message = body.detail;
          }
        } catch {
          // no-op: fallback message marad
        }
        throw new Error(message);
      }

      await res.json();
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hibás email vagy jelszó.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
      <form
        onSubmit={onSubmit}
        className="bg-slate-900 border border-slate-800 p-6 rounded-xl w-full max-w-sm space-y-4"
      >
        <h1 className="text-xl text-white font-bold">RepStat belépés</h1>
        <p className="text-sm text-slate-400">
          Jelentkezz be a dashboard, blokkok és gyakorlatok kezeléséhez.
        </p>

        <input
          className="w-full p-2 rounded bg-slate-800 text-white"
          type="email"
          value={email}
          placeholder="Email"
          required
          autoComplete="email"
          onChange={(e) => setEmail(e.target.value)}
        />

        <input
          className="w-full p-2 rounded bg-slate-800 text-white"
          type="password"
          value={password}
          placeholder="Jelszó"
          required
          autoComplete="current-password"
          onChange={(e) => setPassword(e.target.value)}
        />

        {error && <p className="text-red-400 text-sm">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-emerald-500 text-black font-semibold p-2 rounded disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? "Belépés..." : "Belépés"}
        </button>

        <p className="text-sm text-slate-400">
          Nincs még fiókod?{" "}
          <Link
            href="/register"
            className="text-emerald-400 hover:text-emerald-300 underline"
          >
            Regisztrálj itt
          </Link>
          .
        </p>
      </form>
    </div>
  );
}
