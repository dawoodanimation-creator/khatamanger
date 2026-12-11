import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
// Accept both names: Supabase calls it "publishable"/"anon" key depending on the dashboard version.
const SUPABASE_KEY = ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)) as string | undefined;

export const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

export function isCloudConfigured(): boolean {
  return supabase !== null;
}

export async function postJournalEntryRpc(
  entry: Record<string, unknown>,
  lines: Array<Record<string, unknown>>
) {
  if (!supabase) return { data: null, error: { message: 'Cloud not configured', status: 0 } };
  return supabase.rpc('post_journal_entry', { p_entry: entry, p_lines: lines });
}

export async function reverseJournalEntryRpc(originalEntryId: string, memo?: string) {
  if (!supabase) return { data: null, error: { message: 'Cloud not configured', status: 0 } };
  return supabase.rpc('reverse_journal_entry', {
    p_original_entry_id: originalEntryId,
    p_memo: memo ?? 'Reversal',
  });
}

export async function pullJournalEntries(shopId: string, sinceIso: string) {
  if (!supabase) return { data: [], error: null };
  return supabase
    .from('journal_entries')
    .select('*, journal_lines(*)')
    .eq('shop_id', shopId)
    .is('deleted_at', null)
    .gt('updated_at', sinceIso)
    .order('updated_at', { ascending: true });
}
