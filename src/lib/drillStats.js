// drillStats.js
// Reads/writes a signed-in user's lifetime Preflop Drill right/wrong totals
// in the `drill_stats` table (see supabase/drill_stats.sql for the schema
// and RLS policies — each user can only touch their own row).

import { supabase } from './supabaseClient.js';

export async function fetchDrillStats(userId) {
  const { data, error } = await supabase
    .from('drill_stats')
    .select('hands, correct')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data; // null if this account has no row yet
}

export async function upsertDrillStats(userId, { hands, correct }) {
  const { error } = await supabase
    .from('drill_stats')
    .upsert({ user_id: userId, hands, correct, updated_at: new Date().toISOString() });
  if (error) throw error;
}
