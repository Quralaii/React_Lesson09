import { COLORS, type ColorId } from '../../../shared/types'

/** Ряд цветных кружков: выбранный обведён рамкой. */
export function ColorPicker({
  value,
  onChange,
}: {
  value: ColorId | undefined
  onChange: (v: ColorId) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {COLORS.map((c) => (
        <button
          key={c.id}
          type="button"
          title={c.label}
          aria-label={c.label}
          aria-pressed={value === c.id}
          onClick={() => onChange(c.id)}
          className="ring-foreground ring-offset-background size-7 rounded-full border ring-offset-2 aria-pressed:ring-2"
          style={{ backgroundColor: c.hex }}
        />
      ))}
    </div>
  )
}
