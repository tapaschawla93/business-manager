'use client';

import { useCallback, useEffect, useState } from 'react';
import { copyMenuState, type CopyMenuState } from '@/lib/googleSheet/copyAvailability';
import { parseGoogleSheetId } from '@/lib/googleSheet/parseSheetId';
import { getSupabaseClient } from '@/lib/supabaseClient';

export function useGoogleSheetCopyReady(refreshKey: string): CopyMenuState {
  const [state, setState] = useState<CopyMenuState>('loading');
  const [tick, setTick] = useState(0);

  const load = useCallback(async (cancelled: () => boolean) => {
    const supabase = getSupabaseClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!token || !userId) {
      if (!cancelled()) setState(copyMenuState({ googleConfigured: false, sheetId: null }));
      return;
    }
    const profilePromise = supabase.from('profiles').select('business_id').eq('id', userId).maybeSingle();
    const statusPromise = fetch('/api/google-sheet/status', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) return { configured: false };
        return (await res.json()) as { configured?: boolean };
      })
      .catch(() => ({ configured: false }));
    const [{ data: profile }, status] = await Promise.all([profilePromise, statusPromise]);
    const businessId = (profile?.business_id as string | undefined) ?? null;
    let sheetId: string | null = null;
    if (businessId) {
      const { data: business, error } = await supabase
        .from('businesses')
        .select('google_sheet_id')
        .eq('id', businessId)
        .maybeSingle();
      if (!error) sheetId = parseGoogleSheetId((business?.google_sheet_id as string | null) ?? '');
    }
    if (!cancelled()) {
      setState(copyMenuState({ googleConfigured: Boolean(status.configured), sheetId }));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setState('loading');
    void load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [load, refreshKey, tick]);

  useEffect(() => {
    function onUpdated() {
      setTick((value) => value + 1);
    }
    window.addEventListener('bizmanager:google-sheet-updated', onUpdated);
    return () => window.removeEventListener('bizmanager:google-sheet-updated', onUpdated);
  }, []);

  return state;
}
