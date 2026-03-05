"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { API_URL } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("A két jelszó nem egyezik.");
      return;
    }

    setLoading(true);
    const normalizedEmail = email.trim().toLowerCase();

    try {
      const registerRes = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: normalizedEmail,
          password,
        }),
      });

      if (!registerRes.ok) {
        let message = "Sikertelen regisztráció.";
        try {
          const body = await registerRes.json();
          if (typeof body?.detail === "string") {
            message = body.detail;
          } else if (Array.isArray(body?.detail)) {
            message = body.detail.map((item: { msg?: string }) => item.msg).filter(Boolean).join(", ");
          }
        } catch {
          // no-op: fallback message marad
        }
        throw new Error(message);
      }

      const loginRes = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          username: normalizedEmail,
          password,
        }),
      });

      if (!loginRes.ok) {
        throw new Error("Regisztráció sikeres, de az automatikus beléptetés sikertelen.");
      }

      await loginRes.json();
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sikertelen regisztráció.");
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
            Create your account and build consistent workout logs.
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
            onChange={(event) => setEmail(event.target.value)}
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
            minLength={8}
            autoComplete="new-password"
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        <div>
          <input
            id="confirmPassword"
            className="app-input h-12 text-base"
            type="password"
            value={confirmPassword}
            placeholder="CONFIRM PASSWORD"
            required
            minLength={8}
            autoComplete="new-password"
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </div>

        {error && <p className="text-red-400 text-sm">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="app-btn-primary w-full h-12 text-base disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? "Creating account..." : "Create account"}
        </button>

        <p className="text-sm app-muted">
          Already have an account?{" "}
          <Link
            href="/login"
            className="text-[var(--accent)] hover:text-[var(--accent-strong)] underline underline-offset-4"
          >
            Sign in
          </Link>
        </p>
      </form>
    </div>
  </div>
  );
}
