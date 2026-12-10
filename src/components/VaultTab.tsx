"use client";

import { useState } from "react";
import {
  Car,
  IndianRupee,
  KeyRound,
  Lightbulb,
  Plus,
  Search,
  StickyNote,
  Trash2,
} from "lucide-react";
import type { VaultCategory, VaultItem } from "@/types/zeroforget";

interface VaultTabProps {
  items: VaultItem[];
  onQuickAdd: (item: {
    title: string;
    category: VaultCategory;
    notes?: string;
    amount_inr?: number;
  }) => void;
  onDelete: (id: string) => void;
}

const CATEGORY_META: Record<
  VaultCategory,
  { label: string; icon: typeof KeyRound; badge: string }
> = {
  object_location: {
    label: "Where I Kept It",
    icon: KeyRound,
    badge: "bg-amber-500/15 text-amber-300",
  },
  parked: {
    label: "Parked Spot",
    icon: Car,
    badge: "bg-sky-500/15 text-sky-300",
  },
  iou: {
    label: "IOU / Money",
    icon: IndianRupee,
    badge: "bg-emerald-500/15 text-emerald-300",
  },
  idea: {
    label: "Idea",
    icon: Lightbulb,
    badge: "bg-purple-500/15 text-purple-300",
  },
  note: {
    label: "Quick Note",
    icon: StickyNote,
    badge: "bg-zinc-700/60 text-zinc-300",
  },
};

export function VaultTab({ items, onQuickAdd, onDelete }: VaultTabProps) {
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState<"all" | VaultCategory>("all");
  const [quickText, setQuickText] = useState("");
  const [quickCat, setQuickCat] = useState<VaultCategory>("object_location");

  const filtered = items
    .filter((i) => (catFilter === "all" ? true : i.category === catFilter))
    .filter((i) => {
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        i.title.toLowerCase().includes(q) ||
        (i.notes || "").toLowerCase().includes(q) ||
        (i.raw_transcript || "").toLowerCase().includes(q) ||
        (i.person_name || "").toLowerCase().includes(q)
      );
    });

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!quickText.trim()) return;
    onQuickAdd({
      title: quickText.trim(),
      category: quickCat,
    });
    setQuickText("");
  }

  return (
    <div className="space-y-4">
      {/* Search Vault */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='Search "passport", "pillar", "Ramesh", "key"...'
          className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 py-3 pl-10 pr-4 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
        />
      </div>

      {/* Category Filter */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCatFilter("all")}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            catFilter === "all"
              ? "bg-amber-500 text-zinc-950"
              : "border border-zinc-800 bg-zinc-900 text-zinc-300"
          }`}
        >
          All ({items.length})
        </button>
        {(Object.keys(CATEGORY_META) as VaultCategory[]).map((cat) => {
          const meta = CATEGORY_META[cat];
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                catFilter === cat
                  ? "bg-amber-500 text-zinc-950"
                  : "border border-zinc-800 bg-zinc-900 text-zinc-300"
              }`}
            >
              {meta.label}
            </button>
          );
        })}
      </div>

      {/* Quick Inline Save */}
      <form
        onSubmit={handleAdd}
        className="flex flex-col gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3 sm:flex-row"
      >
        <input
          type="text"
          value={quickText}
          onChange={(e) => setQuickText(e.target.value)}
          placeholder="Save where you kept something or an IOU..."
          className="flex-1 bg-transparent px-2 text-sm text-white placeholder-zinc-500 focus:outline-none"
        />
        <div className="flex items-center gap-2">
          <select
            value={quickCat}
            onChange={(e) => setQuickCat(e.target.value as VaultCategory)}
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-200"
          >
            <option value="object_location">Where I Kept It</option>
            <option value="parked">Parked Spot</option>
            <option value="iou">IOU / Money</option>
            <option value="idea">Idea</option>
            <option value="note">Note</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Save
          </button>
        </div>
      </form>

      {/* Vault List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-400">
            No saved memories match that search yet.
          </div>
        ) : (
          filtered.map((item) => {
            const meta = CATEGORY_META[item.category];
            const Icon = meta.icon;
            return (
              <div
                key={item.id}
                className="rounded-3xl border border-zinc-800 bg-zinc-900/75 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.badge}`}
                    >
                      <Icon className="h-3 w-3" />
                      {meta.label}
                    </span>
                    <h3 className="text-sm font-bold text-white">
                      {item.title}
                    </h3>
                    {item.notes && (
                      <p className="text-xs text-zinc-300">{item.notes}</p>
                    )}
                    {item.raw_transcript &&
                      item.raw_transcript !== item.title && (
                        <p className="text-xs italic text-zinc-400">
                          &ldquo;{item.raw_transcript}&rdquo;
                        </p>
                      )}
                    <p className="text-[11px] text-zinc-500">
                      Saved{" "}
                      {new Date(item.created_at).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    className="rounded-xl p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                    aria-label="Delete vault memory"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {item.photo_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.photo_url}
                    alt={item.title}
                    className="mt-3 max-h-48 w-full rounded-2xl object-cover"
                  />
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
