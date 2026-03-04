import { NextResponse } from "next/server";
import { createClientSupabase } from "@/lib/supabase-client";

export async function POST(request: Request) {
  const supabase = createClientSupabase();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const body = await request.json();
  const { name, category, quantity, unit, expiration_date, action } = body;

  if (action === "add") {
    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("grocery_items")
      .insert({
        name,
        category: category || "Other",
        quantity: quantity || 1,
        unit: unit || null,
        expiration_date: expiration_date || null,
        is_active: true,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, item: data });
  }

  if (action === "consume") {
    const { id } = body;
    if (!id) {
      return NextResponse.json({ error: "ID is required" }, { status: 400 });
    }

    // Get item first
    const { data: item } = await supabase
      .from("grocery_items")
      .select("*")
      .eq("id", id)
      .single();

    if (!item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    // Mark consumed
    await supabase
      .from("grocery_items")
      .update({ is_active: false, consumed_at: new Date().toISOString() })
      .eq("id", id);

    // Add to consumption history
    await supabase.from("consumption_history").insert({
      item_name: item.name,
      quantity: item.quantity,
    });

    return NextResponse.json({ success: true });
  }

  if (action === "delete") {
    const { id } = body;
    if (!id) {
      return NextResponse.json({ error: "ID is required" }, { status: 400 });
    }

    await supabase.from("grocery_items").delete().eq("id", id);
    return NextResponse.json({ success: true });
  }

  if (action === "list") {
    const { data, error } = await supabase
      .from("grocery_items")
      .select("*")
      .eq("is_active", true)
      .order("added_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ items: data });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
