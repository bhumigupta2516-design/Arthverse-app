import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfigInfo {
  url: string;
  anonKey: string;
  source: 'env' | 'none';
  isValid: boolean;
}

const GLOBAL_CACHE_KEY = '__arthverse_supabase_client_cache__';

interface GlobalClientCache {
  client: SupabaseClient | null;
  url: string;
  key: string;
}

function getClientCache(): GlobalClientCache {
  const g = globalThis as Record<string, any>;
  if (!g[GLOBAL_CACHE_KEY]) {
    g[GLOBAL_CACHE_KEY] = { client: null, url: '', key: '' };
  }
  return g[GLOBAL_CACHE_KEY] as GlobalClientCache;
}

function isValidHttpUrl(val: string): boolean {
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSupabaseConfig(): SupabaseConfigInfo {
  const envUrl = (import.meta.env?.VITE_SUPABASE_URL || '').trim();
  const envKey = (import.meta.env?.VITE_SUPABASE_ANON_KEY || '').trim();

  if (envUrl && envKey && !envUrl.includes('your-project-id') && isValidHttpUrl(envUrl)) {
    return {
      url: envUrl,
      anonKey: envKey,
      source: 'env',
      isValid: true,
    };
  }

  return {
    url: '',
    anonKey: '',
    source: 'none',
    isValid: false,
  };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig().isValid;
}

export function getSupabaseClient(): SupabaseClient | null {
  const config = getSupabaseConfig();
  if (!config.isValid) {
    return null;
  }

  const cache = getClientCache();
  if (cache.client && cache.url === config.url && cache.key === config.anonKey) {
    return cache.client;
  }

  try {
    cache.client = createClient(config.url, config.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    cache.url = config.url;
    cache.key = config.anonKey;
    return cache.client;
  } catch (err) {
    console.error('Failed to initialize Supabase client:', err);
    return null;
  }
}

export function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}
