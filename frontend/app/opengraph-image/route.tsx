import { ImageResponse } from 'next/og'
import { OG_SIZE, ShareCard } from '@/components/og/ShareCard'
import { getDefaultSiteContent } from '@/lib/site-content'

/**
 * The site-wide share card: `GET /opengraph-image`, the image of every page except an article, which gets its own card from the same
 * component (app/api/og/posts/[slug]/route.tsx). Every page names it with its size and alt through `siteOgImage` (lib/metadata.ts),
 * because `twitter: { card: 'summary_large_image' }` with no image renders a blank panel.
 *
 * A plain route handler on purpose, not the `opengraph-image` file convention. The convention attaches the image to the root segment
 * of `app/`, which has no layout (each tree has its own root layout), so Next resolved it before any `metadataBase` was known and every
 * build warned about it. The URL is the same as before. app/opengraph-image.test.ts keeps the convention file from coming back.
 *
 * `force-static`: drawn at build time and drawn again when the site content it reads is revalidated, as the convention did.
 */
export const dynamic = 'force-static'

const size = OG_SIZE

export async function GET() {
  const { site } = await getDefaultSiteContent()
  return new ImageResponse(
    <ShareCard
      title={site.name}
      // 76, the size this card has always used. The name is short and never wraps, so it
      // can carry the extra weight that an article title cannot.
      titleSize={76}
      subtitle={site.tagline || undefined}
      footer={site.positioning}
    />,
    size,
  )
}
