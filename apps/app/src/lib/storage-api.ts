import { type AuthSession, createAuthenticatedScaceClient } from '@/lib/auth';
import { getApiErrorMessage } from '@/lib/catalog-api';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export type PublicImageAssetPurpose = 'logo' | 'signature' | 'variant-image';

export interface UploadedPublicImageAsset {
  objectId: string;
  assetUrl: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export function buildPublicStorageAssetUrl(apiBaseUrl: string, objectId: string): string {
  const base = (apiBaseUrl || '').trim().replace(/\/+$/, '');
  const path = `/api/v1/storage/assets/${encodeURIComponent(objectId)}`;
  return base ? `${base}${path}` : path;
}

export function validateImageUploadFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    return 'Please choose a PNG, JPEG, WEBP, or GIF image file.';
  }
  if (file.size <= 0) {
    return 'Selected image file is empty.';
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return 'Selected image exceeds the 5 MB limit.';
  }
  return null;
}

export async function uploadPublicImageAsset(
  session: AuthSession,
  file: File,
  options: {
    entityType: 'ORGANIZATION' | 'ITEM';
    entityId?: string | null;
    purpose: PublicImageAssetPurpose;
  },
): Promise<UploadedPublicImageAsset> {
  const validationError = validateImageUploadFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const sdk = createAuthenticatedScaceClient(session);
  try {
    const res = await sdk.http.request<{
      id: string;
      originalName?: string;
      mimeType?: string;
      sizeBytes?: number;
    }>({
      method: 'POST',
      path: '/api/v1/storage/objects',
      multipart: {
        file,
        filename: file.name,
        mimeType: file.type.toLowerCase(),
        fields: {
          entityType: options.entityType,
          ...(options.entityId ? { entityId: options.entityId } : {}),
          tags: JSON.stringify(['public-asset', options.purpose]),
          metadata: JSON.stringify({ purpose: options.purpose }),
        },
      },
      responseKind: 'json',
    });

    if (!res?.id) {
      throw new Error('Storage upload succeeded without returning an object ID.');
    }

    return {
      objectId: res.id,
      assetUrl: buildPublicStorageAssetUrl(session.apiBaseUrl, res.id),
      originalName: res.originalName || file.name,
      mimeType: res.mimeType || file.type.toLowerCase(),
      sizeBytes: typeof res.sizeBytes === 'number' ? res.sizeBytes : file.size,
    };
  } catch (err) {
    throw new Error(getApiErrorMessage(err, 'Failed to upload image to storage.'));
  }
}
