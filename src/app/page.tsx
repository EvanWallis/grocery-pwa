"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClientSupabase } from "@/lib/supabase-client";
import { PWARegistration } from "@/components/pwa-registration";

type GroceryItem = {
  id: string;
  name: string;
  category: string | null;
  quantity: number;
  unit: string | null;
  expiration_date: string | null;
  purchased_at: string | null;
  consumed_at: string | null;
  is_active: boolean;
  notes: string | null;
  added_at: string;
};

type ShoppingItem = {
  id: string;
  name: string;
  category: string | null;
  quantity: number;
  unit: string | null;
  notes: string | null;
  added_at: string;
};

type ConsumptionHistory = {
  item_name: string;
  avg_days_between: number;
  last_consumed: string;
};

const categories = [
  "Produce",
  "Dairy",
  "Meat",
  "Bakery",
  "Frozen",
  "Pantry",
  "Beverages",
  "Snacks",
  "Household",
  "Other",
];

const LOCAL_SHOPPING_KEY = "grocery_pwa_shopping_items_v1";

function getDaysUntilExpiration(expDate: string | null) {
  if (!expDate) return null;
  const today = new Date();
  const exp = new Date(expDate);
  return Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function getExpirationStatus(expDate: string | null) {
  const daysUntil = getDaysUntilExpiration(expDate);
  if (daysUntil === null) return null;

  if (daysUntil < 0) return { text: "Expired", color: "text-red-400" };
  if (daysUntil === 0) return { text: "Expires today", color: "text-red-400" };
  if (daysUntil === 1) return { text: "Expires tomorrow", color: "text-yellow-400" };
  if (daysUntil <= 3) return { text: `${daysUntil} days left`, color: "text-yellow-400" };
  return { text: `${daysUntil} days left`, color: "text-green-400" };
}

function loadLocalShoppingItems(): ShoppingItem[] {
  if (typeof window === "undefined") return [];
  const raw = localStorage.getItem(LOCAL_SHOPPING_KEY);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as ShoppingItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalShoppingItems(items: ShoppingItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LOCAL_SHOPPING_KEY, JSON.stringify(items));
}

export default function GroceryPage() {
  const [items, setItems] = useState<GroceryItem[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [viewMode, setViewMode] = useState<"pantry" | "shopping">("pantry");
  const [newItem, setNewItem] = useState({ name: "", category: "Other", quantity: 1, unit: "", expiration_date: "" });
  const [recommendations, setRecommendations] = useState<ConsumptionHistory[]>([]);
  const [shoppingMode, setShoppingMode] = useState<"supabase" | "local">("supabase");

  const supabase = createClientSupabase();

  const loadPantryItems = useCallback(async () => {
    if (!supabase) {
      setItems([]);
      return;
    }

    const { data } = await supabase.from("grocery_items").select("*").eq("is_active", true).order("added_at", { ascending: false });
    setItems(data ?? []);
  }, [supabase]);

  const loadShoppingItems = useCallback(async () => {
    if (!supabase) {
      setShoppingMode("local");
      setShoppingItems(loadLocalShoppingItems());
      return;
    }

    const { data, error } = await supabase.from("shopping_items").select("*").order("added_at", { ascending: false });

    if (error) {
      // Compatibility fallback for environments where migration is not yet applied.
      setShoppingMode("local");
      setShoppingItems(loadLocalShoppingItems());
      return;
    }

    setShoppingMode("supabase");
    setShoppingItems(data ?? []);
  }, [supabase]);

  const loadRecommendations = useCallback(async () => {
    if (!supabase) return;

    const { data: history } = await supabase.from("consumption_history").select("item_name, consumed_at").order("consumed_at", { ascending: false });

    if (!history || history.length === 0) {
      setRecommendations([]);
      return;
    }

    const itemHistory: Record<string, string[]> = {};
    for (const h of history) {
      if (!itemHistory[h.item_name]) itemHistory[h.item_name] = [];
      itemHistory[h.item_name].push(h.consumed_at);
    }

    const recs: ConsumptionHistory[] = [];
    for (const [name, dates] of Object.entries(itemHistory)) {
      if (dates.length < 2) {
        recs.push({ item_name: name, avg_days_between: 0, last_consumed: dates[0] });
        continue;
      }

      let totalDays = 0;
      for (let i = 0; i < dates.length - 1; i++) {
        const d1 = new Date(dates[i]);
        const d2 = new Date(dates[i + 1]);
        totalDays += (d1.getTime() - d2.getTime()) / (1000 * 60 * 60 * 24);
      }

      recs.push({
        item_name: name,
        avg_days_between: Math.round(totalDays / (dates.length - 1)),
        last_consumed: dates[0],
      });
    }

    setRecommendations(recs.sort((a, b) => b.avg_days_between - a.avg_days_between).slice(0, 8));
  }, [supabase]);

  const reloadAll = useCallback(async () => {
    setIsLoading(true);
    await Promise.all([loadPantryItems(), loadShoppingItems(), loadRecommendations()]);
    setIsLoading(false);
  }, [loadPantryItems, loadShoppingItems, loadRecommendations]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reloadAll();
  }, [reloadAll]);

  const addShoppingItem = useCallback(
    async (payload: { name: string; category?: string | null; quantity?: number; unit?: string | null; notes?: string | null }) => {
      const name = payload.name.trim();
      if (!name) return;

      if (shoppingMode === "local" || !supabase) {
        const next: ShoppingItem = {
          id: crypto.randomUUID(),
          name,
          category: payload.category ?? "Other",
          quantity: payload.quantity ?? 1,
          unit: payload.unit ?? null,
          notes: payload.notes ?? null,
          added_at: new Date().toISOString(),
        };
        const updated = [next, ...shoppingItems];
        setShoppingItems(updated);
        saveLocalShoppingItems(updated);
        return;
      }

      await supabase.from("shopping_items").insert({
        name,
        category: payload.category ?? "Other",
        quantity: payload.quantity ?? 1,
        unit: payload.unit ?? null,
        notes: payload.notes ?? null,
      });
      await loadShoppingItems();
    },
    [shoppingMode, supabase, shoppingItems, loadShoppingItems],
  );

  const addItem = async () => {
    if (!newItem.name.trim()) return;

    if (viewMode === "shopping") {
      await addShoppingItem({
        name: newItem.name,
        category: newItem.category,
        quantity: newItem.quantity,
        unit: newItem.unit || null,
        notes: null,
      });
    } else if (supabase) {
      await supabase.from("grocery_items").insert({
        name: newItem.name,
        category: newItem.category,
        quantity: newItem.quantity,
        unit: newItem.unit || null,
        expiration_date: newItem.expiration_date || null,
        purchased_at: new Date().toISOString(),
        is_active: true,
      });
      await loadPantryItems();
    }

    setNewItem({ name: "", category: "Other", quantity: 1, unit: "", expiration_date: "" });
    setShowAddForm(false);
  };

  const markConsumed = async (item: GroceryItem) => {
    if (!supabase) return;

    await supabase.from("grocery_items").update({ is_active: false, consumed_at: new Date().toISOString() }).eq("id", item.id);
    await supabase.from("consumption_history").insert({ item_name: item.name, quantity: item.quantity });

    await Promise.all([loadPantryItems(), loadRecommendations()]);
  };

  const deletePantryItem = async (id: string) => {
    if (!supabase) return;
    await supabase.from("grocery_items").delete().eq("id", id);
    await loadPantryItems();
  };

  const deleteShoppingItem = async (id: string) => {
    if (shoppingMode === "local" || !supabase) {
      const updated = shoppingItems.filter((item) => item.id !== id);
      setShoppingItems(updated);
      saveLocalShoppingItems(updated);
      return;
    }

    await supabase.from("shopping_items").delete().eq("id", id);
    await loadShoppingItems();
  };

  const markPurchased = async (shoppingItem: ShoppingItem) => {
    if (supabase) {
      await supabase.from("grocery_items").insert({
        name: shoppingItem.name,
        category: shoppingItem.category,
        quantity: shoppingItem.quantity,
        unit: shoppingItem.unit,
        expiration_date: null,
        purchased_at: new Date().toISOString(),
        is_active: true,
      });
    }

    await deleteShoppingItem(shoppingItem.id);
    await loadPantryItems();
  };

  const itemsByCategory = items.reduce((acc, item) => {
    const cat = item.category || "Other";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(item);
    return acc;
  }, {} as Record<string, GroceryItem[]>);

  const activeItemNames = useMemo(() => new Set(items.map((item) => item.name.trim().toLowerCase())), [items]);
  const shoppingItemNames = useMemo(() => new Set(shoppingItems.map((item) => item.name.trim().toLowerCase())), [shoppingItems]);

  const expiringSoonItems = useMemo(
    () => items.filter((item) => {
      const daysUntil = getDaysUntilExpiration(item.expiration_date);
      return daysUntil !== null && daysUntil <= 3;
    }),
    [items],
  );

  const restockCandidates = useMemo(
    () =>
      recommendations.filter((rec) => {
        const key = rec.item_name.trim().toLowerCase();
        return !activeItemNames.has(key) && !shoppingItemNames.has(key);
      }),
    [recommendations, activeItemNames, shoppingItemNames],
  );

  const shoppingBadgeCount = shoppingItems.length + restockCandidates.length + expiringSoonItems.length;

  return (
    <>
      <PWARegistration />
      <div className="min-h-screen bg-[#0f0f1a] text-white">
        <div className="mx-auto max-w-md px-4 py-6">
          <header className="mb-6">
            <h1 className="text-2xl font-semibold">Grocery List</h1>
            <p className="text-sm text-gray-400">Track pantry inventory and separate shopping flow</p>
          </header>

          <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/5 p-1">
            <button
              type="button"
              onClick={() => setViewMode("pantry")}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                viewMode === "pantry" ? "bg-indigo-600 text-white" : "text-gray-300 hover:bg-white/5"
              }`}
            >
              Pantry ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("shopping")}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                viewMode === "shopping" ? "bg-indigo-600 text-white" : "text-gray-300 hover:bg-white/5"
              }`}
            >
              Shopping ({shoppingBadgeCount})
            </button>
          </div>

          <button onClick={() => setShowAddForm(!showAddForm)} className="mb-4 w-full rounded-lg bg-indigo-600 px-4 py-3 font-medium hover:bg-indigo-500">
            {showAddForm ? "Cancel" : viewMode === "shopping" ? "+ Add to Shopping List" : "+ Add Pantry Item"}
          </button>

          {showAddForm && (
            <div className="mb-6 rounded-xl border border-white/10 bg-white/5 p-4">
              <input
                type="text"
                placeholder="Item name"
                value={newItem.name}
                onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                className="mb-3 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white placeholder-gray-500"
              />
              <select
                value={newItem.category}
                onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
                className="mb-3 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <div className="mb-3 flex gap-2">
                <input
                  type="number"
                  placeholder="Qty"
                  value={newItem.quantity}
                  onChange={(e) => setNewItem({ ...newItem, quantity: parseInt(e.target.value) || 1 })}
                  className="w-20 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white"
                />
                <input
                  type="text"
                  placeholder="Unit (optional)"
                  value={newItem.unit}
                  onChange={(e) => setNewItem({ ...newItem, unit: e.target.value })}
                  className="flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white placeholder-gray-500"
                />
              </div>

              {viewMode === "pantry" && (
                <input
                  type="date"
                  value={newItem.expiration_date}
                  onChange={(e) => setNewItem({ ...newItem, expiration_date: e.target.value })}
                  className="mb-3 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white"
                />
              )}

              <button onClick={addItem} className="w-full rounded-lg bg-green-600 px-4 py-2 font-medium hover:bg-green-500">
                {viewMode === "shopping" ? "Add to Shopping List" : "Add to Pantry"}
              </button>
            </div>
          )}

          {isLoading ? (
            <p className="text-center text-gray-400">Loading...</p>
          ) : viewMode === "shopping" ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <h3 className="mb-2 text-sm font-medium uppercase text-gray-300">To Buy</h3>
                {shoppingItems.length === 0 ? (
                  <p className="text-sm text-gray-500">Shopping list is empty.</p>
                ) : (
                  <div className="space-y-2">
                    {shoppingItems.map((item) => (
                      <div key={item.id} className="flex items-center justify-between rounded-lg bg-black/20 p-3">
                        <div>
                          <p className="text-sm font-medium text-white">
                            {item.quantity} {item.unit ?? ""} {item.name}
                          </p>
                          <p className="text-xs text-gray-400">{item.category || "Other"}</p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => markPurchased(item)}
                            className="rounded-lg bg-green-600/20 px-3 py-1 text-sm text-green-400 hover:bg-green-600/40"
                          >
                            Purchased
                          </button>
                          <button
                            onClick={() => deleteShoppingItem(item.id)}
                            className="rounded-lg bg-red-600/20 px-3 py-1 text-sm text-red-400 hover:bg-red-600/40"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <h3 className="mb-2 text-sm font-medium uppercase text-gray-300">Expiring Soon</h3>
                {expiringSoonItems.length === 0 ? (
                  <p className="text-sm text-gray-500">Nothing urgent right now.</p>
                ) : (
                  <div className="space-y-2">
                    {expiringSoonItems.map((item) => {
                      const expStatus = getExpirationStatus(item.expiration_date);
                      return (
                        <div key={item.id} className="flex items-center justify-between rounded-lg bg-black/20 p-3">
                          <div>
                            <p className="text-sm font-medium text-white">{item.name}</p>
                            {expStatus ? <p className={`text-xs ${expStatus.color}`}>{expStatus.text}</p> : null}
                          </div>
                          <button
                            onClick={() => markConsumed(item)}
                            className="rounded-lg bg-green-600/20 px-3 py-1 text-sm text-green-400 hover:bg-green-600/40"
                          >
                            Used
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4">
                <h3 className="mb-2 text-sm font-medium uppercase text-indigo-300">Likely Restocks</h3>
                {restockCandidates.length === 0 ? (
                  <p className="text-sm text-gray-300">No restock suggestions yet. Keep logging meals.</p>
                ) : (
                  <div className="space-y-2">
                    {restockCandidates.map((rec) => (
                      <div key={rec.item_name} className="flex items-center justify-between rounded-lg bg-black/20 p-3">
                        <div>
                          <p className="text-sm font-medium text-white">{rec.item_name}</p>
                          <p className="text-xs text-gray-400">Avg restock cycle: {rec.avg_days_between || "few"} days</p>
                        </div>
                        <button
                          onClick={() => addShoppingItem({ name: rec.item_name, category: "Other", quantity: 1 })}
                          className="rounded-lg bg-indigo-600/30 px-3 py-1 text-sm text-indigo-300 hover:bg-indigo-600/50"
                        >
                          Add
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : items.length === 0 ? (
            <p className="text-center text-gray-400">No pantry items yet. Add something.</p>
          ) : (
            Object.entries(itemsByCategory).map(([category, categoryItems]) => (
              <div key={category} className="mb-4">
                <h3 className="mb-2 text-sm font-medium text-gray-400 uppercase">{category}</h3>
                <div className="space-y-2">
                  {categoryItems.map((item) => {
                    const expStatus = getExpirationStatus(item.expiration_date);
                    return (
                      <div key={item.id} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-3">
                        <div className="flex-1">
                          <p className="font-medium">
                            {item.quantity} {item.unit} {item.name}
                          </p>
                          {expStatus ? <p className={`text-xs ${expStatus.color}`}>{expStatus.text}</p> : null}
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => markConsumed(item)}
                            className="rounded-lg bg-green-600/20 px-3 py-1 text-sm text-green-400 hover:bg-green-600/40"
                          >
                            Ate
                          </button>
                          <button
                            onClick={() => deletePantryItem(item.id)}
                            className="rounded-lg bg-red-600/20 px-3 py-1 text-sm text-red-400 hover:bg-red-600/40"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}

          {shoppingMode === "local" && (
            <p className="mt-4 text-center text-xs text-amber-300/80">Shopping list is using local fallback storage until the shopping_items migration is applied.</p>
          )}
        </div>
      </div>
    </>
  );
}
