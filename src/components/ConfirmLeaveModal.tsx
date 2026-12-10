import React from 'react'
import { AlertTriangle, X } from 'lucide-react'

interface ConfirmLeaveModalProps {
  isOpen: boolean
  archiveName: string
  onStay: () => void
  onConfirmLeave: () => void
}

export const ConfirmLeaveModal: React.FC<ConfirmLeaveModalProps> = ({
  isOpen,
  archiveName,
  onStay,
  onConfirmLeave,
}) => {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={onStay}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-leave-title"
        className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <h2 id="confirm-leave-title" className="font-semibold text-sm">
              Close loaded archive?
            </h2>
          </div>
          <button
            type="button"
            onClick={onStay}
            className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-500 cursor-pointer"
            aria-label="Cancel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-2 text-sm text-zinc-600 dark:text-zinc-300">
          <p>
            Closing <strong className="text-zinc-900 dark:text-zinc-100">{archiveName}</strong>{' '}
            clears the imported messages from browser memory.
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Because nothing is stored on a server, you will need to import your{' '}
            <code className="font-mono">.zip</code> file again to view these conversations.
          </p>
        </div>

        <div className="px-5 py-3 bg-zinc-50 dark:bg-zinc-900/60 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onStay}
            className="px-4 py-1.5 rounded-xl text-xs font-medium bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300/80 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 cursor-pointer transition"
          >
            Stay here
          </button>
          <button
            type="button"
            onClick={onConfirmLeave}
            className="px-4 py-1.5 rounded-xl text-xs font-medium bg-red-600 hover:bg-red-500 text-white cursor-pointer transition"
          >
            Close archive
          </button>
        </div>
      </div>
    </div>
  )
}
