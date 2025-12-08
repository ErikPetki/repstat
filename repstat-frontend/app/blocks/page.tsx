"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, getToken, clearToken } from "@/lib/api";
import { WorkoutBlock, WorkoutBlockCreate } from "./types";
import { AppShell } from "@/components/layout/AppShell";

export default function BlocksPage() {
  const router = useRouter();

  const [blocks, setBlocks] = useState<WorkoutBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Blokkok betöltése
  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.push("/login");
      return;
    }

    async function loadBlocks() {
      try {
        setError(null);
        setLoading(true);

        const data = await apiFetch<WorkoutBlock[]>("/blocks", {
          auth: true,
        });

        setBlocks(data);
      } catch (err) {
        console.error(err);
        setError("Nem sikerült betölteni a blokkokat.");
        clearToken();
        router.push("/login");
      } finally {
        setLoading(false);
      }
    }

    loadBlocks();
  }, [router]);

  // Új blokk létrehozása
  async function handleCreateBlock(e: FormEvent) {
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

      // hozzáadjuk a listához és ürítjük a formot
      setBlocks((prev) => [...prev, created]);
      setNewName("");
      setNewDesc("");

      // akár rögtön át is navigálhatunk a blokk szerkesztő oldalára
      router.push(`/blocks/${created.id}`);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült létrehozni a blokkot.");
    } finally {
      setCreating(false);
    }
  }

  // blokk törlése
  async function handleDeleteBlock(id: number) {
    if (!confirm("Biztosan törlöd ezt a blokkot?")) return;

    try {
      setDeletingId(id);
      setError(null);

      await apiFetch<void>(`/blocks/${id}`, {
        method: "DELETE",
        auth: true,
      });

      setBlocks((prev) => prev.filter((b) => b.id !== id));
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni a blokkot.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <AppShell title="Edzés blokkok">
      <div className="space-y-4">
        {/* Hibaüzenet */}
        {error && (
          <p className="text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="grid gap-6 md:grid-cols-3">
          {/* Bal oldali kártya – új blokk létrehozása */}
          <section className="bg-slate-900 rounded-2xl border border-slate-800 p-4 h-fit">
            <h2 className="text-lg font-semibold mb-3">Új blokk</h2>
            <form onSubmit={handleCreateBlock} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Név</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Pl. Push A, Pull B..."
                  className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Leírás (opcionális)
                </label>
                <textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Rövid leírás..."
                  className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  rows={3}
                />
              </div>

              <button
                type="submit"
                disabled={creating || !newName.trim()}
                className="w-full px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold text-sm hover:bg-emerald-400 disabled:bg-emerald-800 disabled:cursor-not-allowed"
              >
                {creating ? "Létrehozás..." : "Létrehozás"}
              </button>
            </form>
          </section>

          {/* Jobb oldal – blokkok listája */}
          <section className="md:col-span-2 bg-slate-900 rounded-2xl border border-slate-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold">Létező blokkok</h2>
              <p className="text-xs text-slate-400">
                Összesen {blocks.length} blokk
              </p>
            </div>

            {loading ? (
              <p className="text-slate-400 text-sm">Betöltés...</p>
            ) : blocks.length === 0 ? (
              <p className="text-slate-400 text-sm">
                Még nincs blokkod. Hozz létre egyet bal oldalt! 💪
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-2">
                {blocks.map((block) => (
                  <div
                    key={block.id}
                    onClick={() => router.push(`/blocks/${block.id}`)}
                    className="group bg-slate-950 border border-slate-800 rounded-xl p-4 hover:border-emerald-500/60 hover:bg-slate-900 transition cursor-pointer flex flex-col justify-between"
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
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                      {/* Ha a WorkoutBlock tartalmaz exercises tömböt, ez jól fog működni */}
                      {"exercises" in block && Array.isArray((block as any).exercises) && (
                        <span>
                          {((block as any).exercises as any[]).length} gyakorlat
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteBlock(block.id);
                        }}
                        disabled={deletingId === block.id}
                        className="px-3 py-1 rounded bg-red-600 text-slate-50 hover:bg-red-500 disabled:bg-red-900 disabled:cursor-not-allowed"
                      >
                        {deletingId === block.id ? "Törlés..." : "Törlés"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}


