'use client';

import type { Thumbnail } from '@you-are/shared';
import { useState } from 'react';

/**
 * The article's lead image, a Wikimedia thumbnail the browser loads directly. Without one, or when it fails to load,
 * a quiet frame with the person's initial holds the place so the cards line up. The name is always next to it, so the
 * image carries no text of its own.
 */
export function LeaderPhoto({ thumbnail, name }: { thumbnail: Thumbnail | null; name: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = thumbnail !== null && thumbnail.url !== failedUrl;
  return (
    <span
      className="block h-17.5 w-14 flex-none overflow-hidden rounded-sm border border-border bg-background"
      aria-hidden="true"
    >
      {showImage ? (
        // Wikimedia already sized it; the image optimiser would only add a hop and a quota.
        <img
          src={thumbnail.url}
          width={thumbnail.width}
          height={thumbnail.height}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="block size-full object-cover object-top"
          onError={() => setFailedUrl(thumbnail.url)}
        />
      ) : (
        <span className="grid size-full place-items-center font-serif text-[1.5rem] text-muted-foreground">{Array.from(name.trim())[0]?.toUpperCase()}</span>
      )}
    </span>
  );
}
