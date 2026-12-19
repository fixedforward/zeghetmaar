import { useState, type KeyboardEvent } from 'react'

type Props = {
  saving: boolean
  error: string | null
  onSave: (english: string, options: string[]) => Promise<boolean>
}

// Like the Fraselijst add form: the English phrase plus any Dutch options I already know.
export function AddIslandForm({ saving, error, onSave }: Props) {
  const [english, setEnglish] = useState('')
  const [options, setOptions] = useState([''])

  const save = async () => {
    if (!english.trim() || saving) return
    if (await onSave(english.trim(), options.map(o => o.trim()).filter(Boolean))) {
      setEnglish('')
      setOptions([''])
    }
  }

  const onEnter = (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    save()
  }

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="island-english" className="block text-sm font-medium text-gray-700 mb-1">Engelse frase</label>
        <input
          id="island-english"
          value={english}
          onChange={e => setEnglish(e.target.value)}
          onKeyDown={onEnter}
          placeholder="Bijv. I usually work from home on Fridays"
          className="w-full p-2 border rounded"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Nederlandse opties <span className="font-normal text-gray-400">(optioneel)</span></label>
        <div className="space-y-2">
          {options.map((option, i) => (
            <div key={i} className="flex gap-2 items-center">
              <input
                aria-label={`Optie ${i + 1}`}
                value={option}
                onChange={e => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))}
                onKeyDown={onEnter}
                placeholder="Bijv. Op vrijdag werk ik meestal thuis."
                className="flex-1 p-2 border rounded"
              />
              {options.length > 1 && (
                <button
                  onClick={() => setOptions(options.filter((_, j) => j !== i))}
                  title="Optie weghalen"
                  className="text-gray-400 hover:text-gray-600 text-sm shrink-0"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
        <button onClick={() => setOptions([...options, ''])} className="mt-2 text-sm text-blue-600 hover:underline">
          + Optie toevoegen
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        onClick={save}
        disabled={saving || !english.trim()}
        className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50"
      >
        {saving ? 'Opslaan...' : 'Opslaan'}
      </button>
    </div>
  )
}
