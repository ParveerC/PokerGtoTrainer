// handResults.js
// Per-decision history for the Preflop Drill. Signed-in users get every
// decision saved to the `hand_results` table (see supabase/hand_results.sql;
// RLS limits each user to their own rows). Signed-out users get the same
// history in localStorage, capped so it can't grow without bound.

import { supabase } from './supabaseClient.js';
import { loadJSON, saveJSON } from './storage.js';

const LOCAL_KEY = 'rangeFirst:handResults';
const LOCAL_CAP = 3000;
const REMOTE_PAGE = 1000;
const REMOTE_CAP = 5000;

const COLUMNS = 'created_at, mode, position, stack, hand, cards, action, correct_action, is_correct';

export function loadLocalResults() {
  const rows = loadJSON(LOCAL_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

export function appendLocalResult(row) {
  const rows = loadLocalResults();
  rows.push(row);
  const trimmed = rows.length > LOCAL_CAP ? rows.slice(rows.length - LOCAL_CAP) : rows;
  saveJSON(LOCAL_KEY, trimmed);
  return trimmed;
}

// Most recent REMOTE_CAP decisions for this user, oldest first.
export async function fetchHandResults(userId) {
  const out = [];
  for (let from = 0; from < REMOTE_CAP; from += REMOTE_PAGE) {
    const { data, error } = await supabase
      .from('hand_results')
      .select(COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(from, from + REMOTE_PAGE - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < REMOTE_PAGE) break;
  }
  return out.reverse();
}

export async function insertHandResult(userId, row) {
  const { error } = await supabase.from('hand_results').insert({ ...row, user_id: userId });
  if (error) throw error;
}

// Bulk upload (used once to move this browser's history into a new account).
export async function insertHandResults(userId, rows) {
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500).map((r) => ({ ...r, user_id: userId }));
    const { error } = await supabase.from('hand_results').insert(chunk);
    if (error) throw error;
  }
}
