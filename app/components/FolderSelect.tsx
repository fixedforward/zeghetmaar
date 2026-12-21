import { useId } from 'react'

type Props = {
  label: string
  value: string
  onChange: (value: string) => void
  options: string[]
  placeholder?: string
}

// A text field that suggests the existing names but also accepts a new one.
export function FolderSelect({ label, value, onChange, options, placeholder }: Props) {
  const id = useId()
  return (
    <div>
      <label htmlFor={`${id}-input`} className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <input
        id={`${id}-input`}
        list={id}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full p-2 border rounded text-sm bg-white"
      />
      <datalist id={id}>
        {options.map(n => <option key={n} value={n} />)}
      </datalist>
    </div>
  )
}
