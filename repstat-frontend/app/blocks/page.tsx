"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, getToken, clearToken } from "@/lib/api";
import { WorkoutBlock, WorkoutBlockCreate } from "./types";

export default function BlocksPage() {
  const router = useRouter();
  const [blocks, setBlocks] = useState<WorkoutBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Új blokk form state
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.push("/login");
      return;
    }

    loadBlocks();
  }, [router]);

  async function loadBlocks() {
    try {
      setLoading(true);
      setError(null);
      const data = await apiFetch<WorkoutBlock[]>("/blocks", { auth: true });
      setBlocks(data);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült betölteni a blokkokat.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateBlock(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;

    try {
      setCreating(true);
      setError(null);

      const payload: WorkoutBlockCreate = {
        name: newName.trim(),
        description: newDesc.trim() || null,
        exercises: [],
      };

      const created = await apiFetch<WorkoutBlock>("/blocks", {
        method: "POST",
        auth: true,
        body: payload,
      });

      // Hozzáadjuk a listához és ürítjük a formot
      setBlocks((prev) => [...prev, created]);
      setNewName("");
      setNewDesc("");

      // Opcionálisan átirányíthatjuk egyből a szerkesztőre
      router.push(`/blocks/${created.id}`);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült létrehozni a blokkot.");
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteBlock(id: number) {
    if (!confirm("Biztosan törlöd ezt a blokkot?")) return;

    try {
      await apiFetch<void>(`/blocks/${id}`, {
        method: "DELETE",
        auth: true,
      });
      setBlocks((prev) => prev.filter((b) => b.id !== id));
    } catch (err) {
      console.error(err);
      alert("Nem sikerült törölni a blokkot.");
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6">
      <header className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold">Edzés Blokkok</h1>
          <button
            onClick={() => router.push("/dashboard")}
            className="text-sm text-slate-300 hover:text-white hover:underline"
          >
            ← Vissza a dashboardra
          </button>
        </div>
      </header>

      {error && (
        <p className="mb-4 text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-3">
        {/* Bal oldali sáv: Létrehozás */}
        <section className="bg-slate-900 rounded-2xl border border-slate-800 p-4 h-fit">
          <h2 className="text-lg font-semibold mb-3">Új Blokk</h2>
          <form onSubmit={handleCreateBlock} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Név</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Pl. Push A, Pull B..."
                className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Leírás (opcionális)</label>
              <textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Rövid leírás..."
                className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                rows={3}
              />
            </div>
            <button
              type="submit"
              disabled={creating || !newName.trim()}
              className="w-full px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold hover:bg-emerald-400 disabled:bg-emerald-800 disabled:cursor-not-allowed"
            >
              {creating ? "Létrehozás..." : "Létrehozás"}
            </button>
          </form>
        </section>

        {/* Jobb oldali sáv: Lista */}
        <section className="md:col-span-2 space-y-4">
          {loading ? (
            <p>Betöltés...</p>
          ) : blocks.length === 0 ? (
            <div className="text-center py-10 text-slate-400 bg-slate-900 rounded-2xl border border-slate-800">
              <p>Még nincs létrehozva blokk.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-2">
              {blocks.map((block) => (
                <div
                  key={block.id}
                  onClick={() => router.push(`/blocks/${block.id}`)}
                  className="group bg-slate-900 border border-slate-800 rounded-xl p-4 hover:border-emerald-500/50 transition cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <h3 className="font-semibold text-lg text-emerald-400 group-hover:text-emerald-300">
                      {block.name}
                    </h3>
                    {block.description && (
                      <p className="text-sm text-slate-400 mt-1 line-clamp-2">
                        {block.description}
                      </p>
                    )}
                    <p className="text-xs text-slate-500 mt-3">
                      {block.exercises?.length ?? 0} gyakorlat
                    </p>
                  </div>
                  <div className="mt-4 flex justify-end">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteBlock(block.id);
                      }}
                      className="text-xs px-3 py-1.5 rounded bg-slate-800 text-red-400 hover:bg-red-900/30 hover:text-red-300 transition"
                    >
                      Törlés
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
