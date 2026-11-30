import {createClient, type SanityClient} from '@sanity/client';
import {isSanityConfigured, sanityEnv} from './env';

let cachedReadClient: SanityClient | null = null;

export function getSanityReadClient(): SanityClient | null {
  if (!isSanityConfigured()) {
    return null;
  }
  if (!cachedReadClient) {
    cachedReadClient = createClient({
      projectId: sanityEnv.projectId,
      dataset: sanityEnv.dataset,
      apiVersion: sanityEnv.apiVersion,
      useCdn: true,
    });
  }
  return cachedReadClient;
}

export function getSanityWriteClient(): SanityClient | null {
  if (!isSanityConfigured()) {
    return null;
  }
  const token = typeof process !== 'undefined' ? process.env?.SANITY_API_TOKEN : undefined;
  if (!token) {
    return null;
  }
  return createClient({
    projectId: sanityEnv.projectId,
    dataset: sanityEnv.dataset,
    apiVersion: sanityEnv.apiVersion,
    token,
    useCdn: false,
  });
}
