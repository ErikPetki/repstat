"use client";

import Link from "next/link";
import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { API_URL } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();

  async function handleDevLogin() {
    // Mivel a backend bypass aktív (main.py), nem kell ténylegesen bejelentkezni.
    // A backend minden kérést automatikusan az 1-es usernek tulajdonít.
    console.log("Dev bypass aktiválva, irány a dashboard...");
    router.push("/dashboard");
    router.refresh();
  }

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
    <div className="min-h-screen px-4 py-10 md:py-14">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-7">
          <p className="text-sm md:text-base font-black uppercase tracking-[0.28em] text-[var(--foreground)]">
            RepStat
          </p>
          <p className="mt-2 text-sm md:text-base app-muted">
            Log your workouts and track your progress.
          </p>
          <div className="mt-4 h-px w-full bg-[var(--border)]" />
          <p className="mt-3 text-[11px] uppercase tracking-[0.16em] app-muted">
            Consistency • Strength • Progress
          </p>
        </div>

      <form
        onSubmit={onSubmit}
        className="w-full space-y-4"
      >
        <div>
          <input
            id="email"
            className="app-input h-12 text-base"
            type="email"
            value={email}
            placeholder="EMAIL"
            required
            autoComplete="email"
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div>
          <input
            id="password"
            className="app-input h-12 text-base"
            type="password"
            value={password}
            placeholder="PASSWORD"
            required
            autoComplete="current-password"
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error && <p className="text-red-400 text-sm">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="app-btn-primary w-full h-12 text-base disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>

        <button
          type="button"
          onClick={handleDevLogin}
          className="w-full h-12 text-base font-bold text-white bg-green-600 hover:bg-green-700 rounded transition-colors mt-4"
        >
          ⚡ Dev Login (Bypass)
        </button>

        <p className="text-sm app-muted">
          Don&apos;t have an account?{" "}
          <Link
            href="/register"
            className="text-[var(--accent)] hover:text-[var(--accent-strong)] underline underline-offset-4"
          >
            Create one
          </Link>
        </p>
      </form>
    </div>
  </div>
  );
}
