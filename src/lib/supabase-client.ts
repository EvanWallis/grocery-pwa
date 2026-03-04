import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const createClientSupabase = () => {
  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn("Supabase not configured - NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY required");
    return null;
  }
  return createClient(supabaseUrl, supabaseAnonKey);
};

export const isSupabaseConfigured = !!(supabaseUrl && supabaseAnonKey);
