import type { ComponentType } from 'react'
import { ArchiveIcon, LayersIcon, NewspaperIcon, TagsIcon, type IconProps } from '@/components/icons'

/** The four ways to view posts: the Explore group of the sidebar, the left rail of an article and the search palette. */
export type WritingSection = 'latest' | 'series' | 'topics' | 'archive'

export const WRITING_SECTIONS: readonly {
  key: WritingSection
  href: string
  labelKey: string
  Icon: ComponentType<IconProps>
}[] = [
  { key: 'latest', href: '/writing', labelKey: 'sectionNav.latest', Icon: NewspaperIcon },
  { key: 'series', href: '/series', labelKey: 'sectionNav.series', Icon: LayersIcon },
  { key: 'topics', href: '/topics', labelKey: 'sectionNav.topics', Icon: TagsIcon },
  { key: 'archive', href: '/archive', labelKey: 'sectionNav.archive', Icon: ArchiveIcon },
]
