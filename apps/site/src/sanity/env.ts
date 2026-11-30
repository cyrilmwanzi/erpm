function readEnv(key: string): string {
  const metaEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, string | undefined>)[key]
      : undefined;
  const nodeEnv = typeof process !== 'undefined' && process.env ? process.env[key] : undefined;
  return (metaEnv ?? nodeEnv ?? '').trim();
}

export const sanityEnv = {
  projectId: readEnv('VITE_SANITY_PROJECT_ID') || readEnv('SANITY_PROJECT_ID'),
  dataset: readEnv('VITE_SANITY_DATASET') || readEnv('SANITY_DATASET') || 'production',
  apiVersion: readEnv('VITE_SANITY_API_VERSION') || '2025-02-01',
};

export function isSanityConfigured(): boolean {
  return Boolean(sanityEnv.projectId && /^[a-z0-9-]+$/.test(sanityEnv.projectId));
}
