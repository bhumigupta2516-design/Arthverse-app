import { createClient, SupabaseClient } from '@supabase/supabase-js';

const STORAGE_KEY_URL = 'arthverse_supabase_url';
const STORAGE_KEY_KEY = 'arthverse_supabase_anon_key';
const STORAGE_KEY_DISABLED = 'arthverse_supabase_disabled';

export interface SupabaseConfigInfo {
  url: string;
  anonKey: string;
  source: 'env' | 'storage' | 'none';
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
  if (typeof window !== 'undefined') {
    if (localStorage.getItem(STORAGE_KEY_DISABLED) === 'true') {
      return {
        url: '',
        anonKey: '',
        source: 'none',
        isValid: false,
      };
    }

    const storedUrl = localStorage.getItem(STORAGE_KEY_URL)?.trim() || '';
    const storedKey = localStorage.getItem(STORAGE_KEY_KEY)?.trim() || '';
    if (storedUrl && storedKey && isValidHttpUrl(storedUrl)) {
      return {
        url: storedUrl,
        anonKey: storedKey,
        source: 'storage',
        isValid: true,
      };
    }
  }

  const envUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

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

export function saveSupabaseConfig(url: string, anonKey: string): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEY_DISABLED);
    localStorage.setItem(STORAGE_KEY_URL, url.trim());
    localStorage.setItem(STORAGE_KEY_KEY, anonKey.trim());
    const cache = getClientCache();
    cache.client = null;
    cache.url = '';
    cache.key = '';
  }
}

export function clearSupabaseConfig(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEY_URL);
    localStorage.removeItem(STORAGE_KEY_KEY);
    localStorage.setItem(STORAGE_KEY_DISABLED, 'true');
    const cache = getClientCache();
    cache.client = null;
    cache.url = '';
    cache.key = '';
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

export async function testSupabaseConnection(url?: string, key?: string): Promise<{ success: boolean; message: string; tablesFound?: string[] }> {
  try {
    const testUrl = (url ?? getSupabaseConfig().url).trim();
    const testKey = (key ?? getSupabaseConfig().anonKey).trim();

    if (!testUrl || !testKey) {
      return { success: false, message: 'URL and Publishable / Anon Key must be provided.' };
    }

    if (!isValidHttpUrl(testUrl)) {
      return { success: false, message: 'Supabase Project URL must start with https:// or http://.' };
    }

    const cache = getClientCache();
    const client =
      cache.client && cache.url === testUrl && cache.key === testKey
        ? cache.client
        : createClient(testUrl, testKey, {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false,
              storageKey: `arthverse_conn_test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            },
          });

    // Use GET with limit(1) instead of HEAD so PostgREST returns real JSON errors (e.g., PGRST205 or invalid key)
    const { error: queryError } = await client
      .from('profiles')
      .select('id')
      .limit(1);

    if (queryError) {
      if (isMissingTableError(queryError)) {
        return {
          success: false,
          message: 'Connected to Supabase project, but tables are missing! Please run the PostgreSQL SQL Schema migration in your Supabase SQL Editor.',
        };
      }

      const msg = String(queryError.message || '').toLowerCase();
      if (
        queryError.code === '42501' ||
        msg.includes('permission denied')
      ) {
        return {
          success: true,
          message: 'Successfully reached Supabase API (RLS active).',
        };
      }

      return {
        success: false,
        message: queryError.message || 'Failed to authenticate with Supabase. Check your Project URL and Publishable / Anon Key.',
      };
    }

    return {
      success: true,
      message: 'Successfully connected to Supabase database and verified tables!',
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Failed to connect to Supabase endpoint.',
    };
  }
}
