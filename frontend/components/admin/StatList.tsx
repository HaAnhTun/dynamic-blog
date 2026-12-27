/** Numbers that stand on their own (they filter nothing): one line, no boxes. `value` is already formatted. */
export function StatList({ stats, className }: { stats: { label: string; value: string }[]; className?: string }) {
  return (
    <dl className={`flex flex-wrap gap-x-10 gap-y-4 ${className ?? ''}`}>
      {stats.map((stat) => (
        <div key={stat.label} className="flex flex-col-reverse">
          <dt className="text-[13px] leading-[18px] text-neutral-600">{stat.label}</dt>
          <dd className="text-xl leading-7 font-semibold tracking-tight tabular-nums text-neutral-900">{stat.value}</dd>
        </div>
      ))}
    </dl>
  )
}
