'use client'

import { createContext, useContext, type ReactNode } from 'react'

/**
 * Whether the site offers the newsletter sign-up, for the client islands of the public shell that link to /newsletter.
 * SiteChrome provides what the server read (lib/newsletter-signup.ts). Outside it the default is yes.
 */
const NewsletterOpen = createContext(true)

export function NewsletterOpenProvider({ open, children }: { open: boolean; children: ReactNode }) {
  return <NewsletterOpen value={open}>{children}</NewsletterOpen>
}

export function useNewsletterOpen(): boolean {
  return useContext(NewsletterOpen)
}
