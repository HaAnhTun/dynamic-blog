'use client'

import { createContext, useContext, type ReactNode } from 'react'

/**
 * Whether the site has GitHub sign-in, for every entry point inside the public shell. SiteChrome provides what the server read
 * (lib/github-sign-in.ts). Outside it (the admin, which renders its login button on the server from the same read) the default
 * is yes.
 */
const GitHubSignIn = createContext(true)

export function GitHubSignInProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return <GitHubSignIn value={enabled}>{children}</GitHubSignIn>
}

export function useGitHubSignIn(): boolean {
  return useContext(GitHubSignIn)
}
