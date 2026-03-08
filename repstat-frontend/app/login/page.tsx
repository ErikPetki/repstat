"use client";

import Link from "next/link";
import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { API_URL } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();

  async function handleDevLogin() {
    console.log("Dev login indítása...");
    try {
      const formData = new URLSearchParams();
      formData.append("username", "petkierik@gmail.com"); 
      formData.append("password", "Password123!"); 

      // 1. Próbálunk belépni
      let res = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: formData,
      });

      // 2. Ha nem sikerült (pl. nincs user), próbálunk regisztrálni
      if (!res.ok) {
        console.log("Login sikertelen, regisztráció megkísérlése...");
        try {
          const regRes = await fetch(`${API_URL}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "petkierik@gmail.com", password: "Password123!" }),
          });
          
          if (regRes.ok) {
            // 3. Ha a regisztráció sikerült, újra megpróbálunk belépni
            res = await fetch(`${API_URL}/auth/login`, {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body: formData,
            });
          }
        } catch (e) {
          console.error("Auto-registration failed", e);
        }
      }

      if (res.ok) {
        console.log("Sikeres belépés, átirányítás...");
        router.push("/dashboard");
        router.refresh();
      } else {
        const text = await res.text();
        console.error("Dev login végső hiba:", res.status, text);
        alert(`Dev login sikertelen (${res.status}). Részletek a konzolban.`);
      }
    } catch (error) {
      console.error("Dev login error:", error);
      alert("Hálózati hiba történt a Dev login során.");
    }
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
