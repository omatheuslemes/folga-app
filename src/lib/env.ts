export type RequiredEnvVar = 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY';

export interface AppEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
  isSupabaseConfigured: boolean;
  missingVars: RequiredEnvVar[];
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

const missingVars: RequiredEnvVar[] = [];

if (!rawUrl || !isValidHttpUrl(rawUrl)) {
  missingVars.push('VITE_SUPABASE_URL');
}

if (!rawAnonKey) {
  missingVars.push('VITE_SUPABASE_ANON_KEY');
}

export const env: AppEnv = {
  supabaseUrl: rawUrl,
  supabaseAnonKey: rawAnonKey,
  isSupabaseConfigured: missingVars.length === 0,
  missingVars,
};
