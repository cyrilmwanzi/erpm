import {createImageUrlBuilder} from '@sanity/image-url';
import type {SanityImageAsset} from '@/lib/types';
import {sanityEnv} from './env';

const builder = createImageUrlBuilder({
  projectId: sanityEnv.projectId || 'scace-demo',
  dataset: sanityEnv.dataset || 'production',
});

export interface WebpTransformOptions {
  width?: number;
  height?: number;
  quality?: number;
  fit?: 'clip' | 'crop' | 'fill' | 'fillmax' | 'max' | 'scale' | 'min';
}

export function hasSanityImageRef(source: SanityImageAsset | null | undefined): boolean {
  return Boolean(source?.asset?._ref || source?.asset?.url);
}

export function buildWebpImageUrl(
  source: SanityImageAsset | null | undefined,
  options: WebpTransformOptions = {},
): string | null {
  if (!hasSanityImageRef(source) || !source) {
    return null;
  }

  // Enforce WebP format on all Sanity CDN image deliveries
  let pipeline = builder
    .image(source)
    .format('webp')
    .quality(options.quality ?? 82);

  if (options.width) {
    pipeline = pipeline.width(options.width);
  }
  if (options.height) {
    pipeline = pipeline.height(options.height);
  }
  if (options.fit) {
    pipeline = pipeline.fit(options.fit);
  }

  return pipeline.url();
}

export function buildWebpSrcSet(
  source: SanityImageAsset | null | undefined,
  widths: number[] = [320, 640, 960, 1280],
  quality = 82,
): string | undefined {
  if (!hasSanityImageRef(source) || !source || !Array.isArray(widths)) {
    return undefined;
  }

  return widths
    .map((width) => {
      const url = buildWebpImageUrl(source, {width, quality});
      return url ? `${url} ${width}w` : null;
    })
    .filter((entry): entry is string => Boolean(entry))
    .join(', ');
}
