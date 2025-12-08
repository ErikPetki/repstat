"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { API_URL, setToken } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          // FastAPI OAuth2PasswordRequestForm általában "username" + "password"-ot vár
          username: email,
          password: password,
        }),
      });

      if (!res.ok) {
        throw new Error(`Status ${res.status}`);
      }

      const data = await res.json(); // { access_token, token_type, ... }
      setToken(data.access_token);
      router.push("/dashboard");
    } catch (err) {
      console.error(err);
      setError("Hibás email vagy jelszó");
    }
  }


  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950">
      <form
        onSubmit={onSubmit}
        className="bg-slate-900 p-6 rounded-xl w-full max-w-sm space-y-4"
      >
        <h1 className="text-xl text-white font-bold">RepStat Login</h1>

        <input
          className="w-full p-2 rounded bg-slate-800 text-white"
          type="email"
          placeholder="Email"
          onChange={(e) => setEmail(e.target.value)}
        />

        <input
          className="w-full p-2 rounded bg-slate-800 text-white"
          type="password"
          placeholder="Jelszó"
          onChange={(e) => setPassword(e.target.value)}
        />

        {error && <p className="text-red-400 text-sm">{error}</p>}

        <button
          type="submit"
          className="w-full bg-emerald-500 text-black font-semibold p-2 rounded"
        >
          Belépés
        </button>
      </form>
    </div>
  );
}

