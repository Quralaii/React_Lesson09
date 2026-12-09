import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export interface Option<T extends string> {
  value: T
  label: string
}

interface FilterSelectProps<T extends string> {
  value: T
  onChange: (value: T) => void
  options: Option<T>[]
  className?: string
}

/** Контролируемый выпадающий список: выбранное значение хранит родитель. */
export function FilterSelect<T extends string>({
  value,
  onChange,
  options,
  className,
}: FilterSelectProps<T>) {
  return (
    <Select
      items={options}
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as T)
      }}
    >
      <SelectTrigger className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
