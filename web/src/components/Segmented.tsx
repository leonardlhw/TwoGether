/** A row of options where exactly one is picked. A thumb slides to the chosen one. */
export function Segmented<T extends string>(props: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  label: string
}) {
  const n = props.options.length
  const i = Math.max(0, props.options.findIndex((o) => o.value === props.value))
  return (
    <div
      className="segmented has-thumb"
      role="radiogroup"
      aria-label={props.label}
      style={{ gridTemplateColumns: `repeat(${n}, 1fr)`, ['--n' as string]: n, ['--i' as string]: i }}
    >
      <span className="segmented-thumb" aria-hidden />
      {props.options.map((o) => (
        <button type="button" key={o.value} role="radio" aria-checked={props.value === o.value} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
