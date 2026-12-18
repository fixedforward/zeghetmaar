import { useEffect } from 'react'

interface Props {
  open: boolean
  title: string
  message: string
  deleting: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDeleteModal({ open, title, message, deleting, onConfirm, onCancel }: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Only this modal closes, not the one underneath it.
      e.stopImmediatePropagation()
      onCancel()
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [open, onCancel])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40"
      onClick={e => { e.stopPropagation(); onCancel() }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="bg-white rounded-lg shadow-xl w-full max-w-sm mx-4 p-6 space-y-4"
        onClick={e => e.stopPropagation()}
      >
        <h2 className="font-semibold text-gray-900">{title}</h2>
        <p className="text-sm text-gray-700">{message}</p>
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            disabled={deleting}
            className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-sm disabled:opacity-50"
          >
            Annuleren
          </button>
          <button
            onClick={onConfirm}
            disabled={deleting}
            autoFocus
            className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 text-sm disabled:opacity-50"
          >
            {deleting ? 'Verwijderen…' : 'Verwijderen'}
          </button>
        </div>
      </div>
    </div>
  )
}
