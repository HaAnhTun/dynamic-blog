import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import type { PostSummary } from '@/lib/types'
import { postPath } from './ArticleJsonLd'
import { partLabel } from './ListRow'
import { PostCover } from './PostCover'
import { ReadingMeta, readingMinutesOf } from './ReadingMeta'
import { seriesPath } from './SeriesEntry'
import { TITLE_LINK } from './SectionHeading'

/** The widths of the two kinds of tile inside HOME_POSTS, for the `sizes` of an uploaded cover. */
const LEAD_SIZES = '(min-width: 1024px) 55rem, 100vw'
const HALF_SIZES = '(min-width: 1024px) 27rem, (min-width: 640px) 50vw, 100vw'

function PostTile({ post, lead, className = '' }: { post: PostSummary; lead: boolean; className?: string }) {
  const t = useTranslations('Site.listing')
  const part = post.series ? partLabel(post.series, t) : null
  return (
    <li className={`min-w-0 ${className}`.trim()}>
      {/* One link per tile: the `::after` of the title covers it, and the focus ring is drawn there, around the whole tile. The
          links to the series and the category lie above it (`z-10`). */}
      <article className="group relative flex h-full flex-col rounded-md bg-neutral-100 dark:bg-neutral-900">
        {/* The picture takes the spare height when the column beside the posts is taller; the ratio is its least height. */}
        <div className={`min-h-0 grow overflow-hidden rounded-t-md ${lead ? 'aspect-[2/1] sm:aspect-[5/2]' : 'aspect-[2/1]'}`}>
          <PostCover post={post} variant="fill" sizes={lead ? LEAD_SIZES : HALF_SIZES} />
        </div>
        <div className="flex flex-col gap-2 p-4 sm:p-5">
          {post.series ? (
            <p className="flex flex-wrap gap-x-4 text-sm font-medium text-neutral-600 dark:text-neutral-400">
              <Link
                href={seriesPath(post.series.slug)}
                className={`relative z-10 min-w-0 [overflow-wrap:anywhere] max-sm:after:absolute max-sm:after:inset-x-0 max-sm:after:-top-4 max-sm:after:-bottom-1.5 ${TITLE_LINK}`}
              >
                {post.series.title}
              </Link>
              {part ? <span>{part}</span> : null}
            </p>
          ) : null}
          <h3
            className={`font-display [overflow-wrap:anywhere] ${
              lead
                ? 'text-[1.375rem] leading-[1.3] font-semibold lg:text-[1.625rem]'
                : 'text-[1.1875rem] leading-[1.4] font-medium'
            }`}
          >
            <Link
              href={postPath(post.slug)}
              className="outline-none after:absolute after:inset-0 after:rounded-md group-hover:text-link-ink focus-visible:after:outline-2 focus-visible:after:outline-offset-[3px] focus-visible:after:outline-brand"
            >
              {post.title}
            </Link>
          </h3>
          {post.excerpt ? (
            <p className="line-clamp-3 max-w-[40rem] [overflow-wrap:anywhere] text-neutral-700 dark:text-neutral-300">
              {post.excerpt}
            </p>
          ) : null}
          <ReadingMeta
            publishedAt={post.publishedAt}
            category={post.category}
            tags={[]}
            readingMinutes={readingMinutesOf(post)}
            className="mt-1 [&_a]:relative [&_a]:z-10"
          />
        </div>
      </article>
    </li>
  )
}

/**
 * The posts of the home page as tiles. Three (or more): the first across both columns, the others below it in pairs. Two: side by
 * side, because two wide tiles on top of each other would outgrow the column beside them. One: the whole width.
 */
export function PostTiles({ posts }: { posts: readonly PostSummary[] }) {
  const pair = posts.length === 2
  return (
    <ul className={`mt-6 grid grow gap-4 sm:gap-5 ${posts.length > 1 ? 'sm:grid-cols-2' : ''}`.trim()}>
      {posts.map((post, index) => {
        const lead = index === 0 && !pair
        return <PostTile key={post.id} post={post} lead={lead} className={lead && posts.length > 1 ? 'sm:col-span-2' : ''} />
      })}
    </ul>
  )
}
