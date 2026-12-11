import { isTauriRuntime } from '@/src/lib/utils';
import { tauriBackend } from './tauriBackend';
import { webIndexedDbBackend } from './webIndexedDbBackend';

export type PosBackend = typeof webIndexedDbBackend;

export const posBackend: PosBackend = isTauriRuntime() ? tauriBackend : webIndexedDbBackend;
