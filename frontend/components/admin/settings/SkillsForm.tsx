'use client'

import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'
import { skillLevelOrder, type Skill, type SkillGroup, type SkillLevel } from '@/lib/site-content-types'
import { CollapsibleItem } from '../CollapsibleItem'
import { openDetailsAround } from '../open-details'
import { FORM_GRID } from '../ui'
import {
  RemoveButton,
  RepeatableSection,
  SaveBar,
  SelectField,
  TextField,
  clean,
  newRow,
  toRows,
  useInitialRows,
  useOpenProblems,
  useSave,
  type Row,
  type SaveSection,
} from './fields'

type ItemRow = { name: string; level: SkillLevel | ''; note: string }
type GroupRow = { id: string; title: string; defaultLevel: SkillLevel; items: Row<ItemRow>[] }

const MAX_GROUPS = 12
const MAX_ITEMS = 30

const toGroupRow = (group: SkillGroup): GroupRow => ({
  id: group.id,
  title: group.title,
  defaultLevel: group.defaultLevel,
  items: toRows(group.items.map((item) => ({ name: item.name, level: item.level ?? '', note: item.note ?? '' }))),
})

function toItem(row: ItemRow): Skill {
  const note = clean(row.note)
  return { name: clean(row.name), ...(row.level === '' ? {} : { level: row.level }), ...(note === '' ? {} : { note }) }
}

/** Skill groups, each with a default level and a list of items that may override it. */
export default function SkillsForm({ value, onSave }: { value: SkillGroup[]; onSave: SaveSection }) {
  const t = useTranslations('Admin.settings.skills')
  const tLevels = useTranslations('Admin.settings.skills.levels')
  const [groups, setGroups] = useState<Row<GroupRow>[]>(() => toRows(value.map(toGroupRow)))
  const initial = useInitialRows(groups)
  const root = useRef<HTMLFormElement>(null)
  const payload = {
    groups: groups.map(({ value: group }) => ({
      id: clean(group.id),
      title: clean(group.title),
      defaultLevel: group.defaultLevel,
      items: group.items.map((item) => toItem(item.value)),
    })),
  } satisfies { groups: SkillGroup[] }
  const save = useSave(onSave, payload)
  useOpenProblems(root, save.problems)

  const levelOptions = skillLevelOrder.map((level) => ({ value: level, label: tLevels(level) }))
  const patchGroup = (uid: number, patch: Partial<GroupRow>) =>
    setGroups((current) => current.map((row) => (row.uid === uid ? { ...row, value: { ...row.value, ...patch } } : row)))
  const editItems = (groupUid: number, change: (items: Row<ItemRow>[]) => Row<ItemRow>[]) =>
    setGroups((current) =>
      current.map((group) =>
        group.uid === groupUid ? { ...group, value: { ...group.value, items: change(group.value.items) } } : group,
      ),
    )
  const patchItem = (groupUid: number, itemUid: number, patch: Partial<ItemRow>) =>
    setGroups((current) =>
      current.map((group) =>
        group.uid === groupUid
          ? {
              ...group,
              value: {
                ...group.value,
                items: group.value.items.map((item) =>
                  item.uid === itemUid ? { ...item, value: { ...item.value, ...patch } } : item,
                ),
              },
            }
          : group,
      ),
    )

  return (
    <form
      ref={root}
      className="space-y-6"
      onInvalidCapture={(event) => openDetailsAround(event.target)}
      onSubmit={(event) => {
        event.preventDefault()
        void save.run(payload)
      }}
    >
      <RepeatableSection
        variant="section"
        heading={t('groups')}
        count={groups.length}
        max={MAX_GROUPS}
        addLabel={t('addGroup')}
        onAdd={() => setGroups((current) => [...current, newRow({ id: '', title: '', defaultLevel: 'worked-with', items: [] })])}
      >
        {groups.map((group, index) => (
          <CollapsibleItem
            key={group.uid}
            position={index + 1}
            name={clean(group.value.title)}
            detail={clean(group.value.id)}
            defaultOpen={initial.size === 1}
            isNew={!initial.has(group.uid)}
            pointer={`/groups/${index}`}
            tools={
              <RemoveButton
                title={t('groupTitle', { n: index + 1 })}
                onRemove={() => setGroups((current) => current.filter((candidate) => candidate.uid !== group.uid))}
              />
            }
          >
            <div className={FORM_GRID}>
              <TextField
                label={t('groupHeading')}
                span={2}
                value={group.value.title}
                onChange={(title) => patchGroup(group.uid, { title })}
                required
                maxLength={60}
              />
              <TextField
                label={t('groupId')}
                span={2}
                value={group.value.id}
                onChange={(id) => patchGroup(group.uid, { id })}
                mono
                required
                maxLength={40}
                hint={t('groupIdHint')}
              />
              <SelectField
                label={t('defaultLevel')}
                span={2}
                value={group.value.defaultLevel}
                onChange={(level) => patchGroup(group.uid, { defaultLevel: level as SkillLevel })}
                options={levelOptions}
              />
              <RepeatableSection
                variant="nested"
                heading={t('items', { n: index + 1 })}
                count={group.value.items.length}
                max={MAX_ITEMS}
                addLabel={t('addItem')}
                onAdd={() => editItems(group.uid, (items) => [...items, newRow({ name: '', level: '', note: '' })])}
              >
                {group.value.items.map((item, itemIndex) => (
                  <div
                    key={item.uid}
                    role="group"
                    aria-label={t('itemTitle', { n: itemIndex + 1 })}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto]"
                  >
                    <TextField
                      label={t('itemName')}
                      className="col-start-1 row-start-1 sm:row-auto"
                      value={item.value.name}
                      onChange={(name) => patchItem(group.uid, item.uid, { name })}
                      required
                      maxLength={60}
                    />
                    <SelectField
                      label={t('itemLevel')}
                      className="col-span-2 sm:col-span-1"
                      value={item.value.level}
                      onChange={(level) => patchItem(group.uid, item.uid, { level: level as SkillLevel | '' })}
                      options={[{ value: '', label: t('levelDefault') }, ...levelOptions]}
                    />
                    <TextField
                      label={t('itemNote')}
                      className="col-span-2 sm:col-span-1"
                      value={item.value.note}
                      onChange={(note) => patchItem(group.uid, item.uid, { note })}
                      maxLength={120}
                    />
                    <div className="col-start-2 row-start-1 mt-[1.625rem] sm:col-start-4">
                      <RemoveButton
                        nested
                        title={t('itemTitle', { n: itemIndex + 1 })}
                        onRemove={() => editItems(group.uid, (items) => items.filter((candidate) => candidate.uid !== item.uid))}
                      />
                    </div>
                  </div>
                ))}
              </RepeatableSection>
            </div>
          </CollapsibleItem>
        ))}
      </RepeatableSection>

      <SaveBar state={save} />
    </form>
  )
}
