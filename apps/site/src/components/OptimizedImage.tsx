import {useState} from 'react';
import {LOCAL_MEDIA} from '@/lib/assets';
import type {MediaSource} from '@/lib/types';
import {buildWebpImageUrl, buildWebpSrcSet} from '@/sanity/image';

export interface OptimizedImageProps {
  media: MediaSource;
  width: number;
  height: number;
  sizes?: string;
  className?: string;
  fallbackClassName?: string;
  priority?: boolean;
}

export function OptimizedImage({
  media,
  width,
  height,
  sizes,
  className = '',
  fallbackClassName = '',
  priority = false,
}: OptimizedImageProps) {
  const [hasError, setHasError] = useState(false);

  const webpUrl = buildWebpImageUrl(media.sanityImage, {width, height, fit: 'crop'});
  const webpSrcSet = buildWebpSrcSet(media.sanityImage);
  const localSrc = media.fallbackKey ? LOCAL_MEDIA[media.fallbackKey] : undefined;
  const resolvedSrc = webpUrl ?? localSrc;

  if (!resolvedSrc || hasError) {
    return (
      <div
        aria-label={media.alt}
        className={`bg-brand-forest font-headline text-brand-lime flex items-center justify-center select-none ${fallbackClassName || className}`}
      >
        <span>{media.fallbackInitials || 'SC'}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      srcSet={webpUrl ? webpSrcSet : undefined}
      sizes={webpUrl ? sizes : undefined}
      alt={media.alt}
      width={width}
      height={height}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
