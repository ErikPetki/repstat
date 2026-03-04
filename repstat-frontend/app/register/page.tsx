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
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
      <form
        onSubmit={onSubmit}
        className="bg-slate-900 border border-slate-800 p-6 rounded-xl w-full max-w-sm space-y-4"
      >
        <h1 className="text-xl text-white font-bold">RepStat regisztráció</h1>
        <p className="text-sm text-slate-400">
          Új fiók létrehozása a teljes funkciókészlet eléréséhez.
        </p>

        <input
          className="w-full p-2 rounded bg-slate-800 text-white"
          type="email"
          value={email}
          placeholder="Email"
          required
          autoComplete="email"
          onChange={(event) => setEmail(event.target.value)}
        />

        <input
          className="w-full p-2 rounded bg-slate-800 text-white"
          type="password"
          value={password}
          placeholder="Jelszó (min. 8 karakter, kis- és nagybetű, szám)"
          required
          minLength={8}
          autoComplete="new-password"
          onChange={(event) => setPassword(event.target.value)}
        />

        <input
          className="w-full p-2 rounded bg-slate-800 text-white"
          type="password"
          value={confirmPassword}
          placeholder="Jelszó megerősítése"
          required
          minLength={8}
          autoComplete="new-password"
          onChange={(event) => setConfirmPassword(event.target.value)}
        />

        {error && <p className="text-red-400 text-sm">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-emerald-500 text-black font-semibold p-2 rounded disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? "Regisztráció..." : "Regisztráció"}
        </button>

        <p className="text-sm text-slate-400">
          Már van fiókod?{" "}
          <Link
            href="/login"
            className="text-emerald-400 hover:text-emerald-300 underline"
          >
            Lépj be itt
          </Link>
          .
        </p>
      </form>
    </div>
  );
}
