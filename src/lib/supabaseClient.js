// supabaseClient.js
// Configured Supabase client, shared across the app. Reads the project URL
// and anon (public) key from Vite env vars — set locally in .env.local
// (gitignored) and mirrored in Vercel's Project Settings > Environment
// Variables for the deployed site. The anon key is safe to ship to the
// browser; access control lives in Supabase's Row Level Security policies,
// not in keeping this key secret.

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Supabase env vars are missing (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY). ' +
    'Set them in .env.local for local dev and in Vercel Project Settings for the deployed site.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
