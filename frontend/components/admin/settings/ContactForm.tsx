'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { Contact, SocialLink } from '@/lib/site-content-types'
import { FORM_GRID } from '../ui'
import {
  RemoveButton,
  RepeatableSection,
  SaveBar,
  TextField,
  clean,
  newRow,
  orNull,
  toRows,
  useSave,
  type Row,
  type SaveSection,
} from './fields'

const MAX_SOCIAL = 10

/** How to reach the owner: email, GitHub, a short blurb and a repeatable list of other links. */
export default function ContactForm({ value, onSave }: { value: Contact; onSave: SaveSection }) {
  const t = useTranslations('Admin.settings.contact')
  const [email, setEmail] = useState(value.email ?? '')
  const [github, setGithub] = useState(value.github ?? '')
  const [blurb, setBlurb] = useState(value.blurb)
  const [rows, setRows] = useState<Row<SocialLink>[]>(() => toRows(value.social))
  const payload = {
    email: orNull(email),
    github: orNull(github),
    blurb: clean(blurb),
    social: rows.map(({ value: row }) => ({ label: clean(row.label), url: clean(row.url) })),
  } satisfies Contact
  const save = useSave(onSave, payload)

  const update = (uid: number, patch: Partial<SocialLink>) =>
    setRows((current) => current.map((row) => (row.uid === uid ? { ...row, value: { ...row.value, ...patch } } : row)))

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault()
        void save.run(payload)
      }}
    >
      <div className={FORM_GRID}>
        <TextField
          label={t('email')}
          span={3}
          value={email}
          onChange={setEmail}
          type="email"
          maxLength={120}
          hint={t('emailHint')}
        />
        <TextField
          label={t('github')}
          span={3}
          value={github}
          onChange={setGithub}
          type="url"
          maxLength={200}
          hint={t('githubHint')}
        />
        <TextField label={t('blurb')} value={blurb} onChange={setBlurb} rows={3} maxLength={300} />
      </div>

      <RepeatableSection
        variant="section"
        heading={t('social')}
        count={rows.length}
        max={MAX_SOCIAL}
        addLabel={t('addSocial')}
        onAdd={() => setRows((current) => [...current, newRow({ label: '', url: '' })])}
      >
        {rows.map((row, index) => (
          <div
            key={row.uid}
            role="group"
            aria-label={t('socialTitle', { n: index + 1 })}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-3 pb-3 sm:grid-cols-[12rem_minmax(0,1fr)_auto]"
          >
            <TextField
              label={t('socialLabel')}
              className="col-start-1 row-start-1 sm:row-auto"
              value={row.value.label}
              onChange={(label) => update(row.uid, { label })}
              required
              maxLength={40}
            />
            <TextField
              label={t('socialUrl')}
              className="col-span-2 sm:col-span-1"
              value={row.value.url}
              onChange={(url) => update(row.uid, { url })}
              required
              mono
              maxLength={200}
              hint={t('socialUrlHint')}
            />
            <div className="col-start-2 row-start-1 mt-[1.625rem] sm:col-start-3">
              <RemoveButton
                nested
                title={t('socialTitle', { n: index + 1 })}
                onRemove={() => setRows((current) => current.filter((candidate) => candidate.uid !== row.uid))}
              />
            </div>
          </div>
        ))}
      </RepeatableSection>

      <SaveBar state={save} />
    </form>
  )
}
