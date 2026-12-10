import React from 'react'
import { Check, UserCheck, X } from 'lucide-react'
import type { IdentityConfig } from '../types/chat'
import type { SenderSummary } from '../lib/identity'
import { formatHandle, normalizeHandle } from '../lib/parser'

interface SettingsModalProps {
  isOpen: boolean
  onClose: () => void
  identityInput: string
  onIdentityInputChange: (value: string) => void
  identity: IdentityConfig
  senders: SenderSummary[]
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  identityInput,
  onIdentityInputChange,
  identity,
  senders,
}) => {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-violet-500" />
            <h2 className="font-semibold text-sm">Identity Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label
              htmlFor="modal-identity-input"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5"
            >
              Your FID or @handle
            </label>
            <div className="flex gap-2">
              <input
                id="modal-identity-input"
                type="text"
                value={identityInput}
                onChange={(e) => onIdentityInputChange(e.target.value)}
                placeholder="e.g. 268438 or @cashlessman.eth"
                className="flex-1 px-3 py-2 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              />
              {identityInput && (
                <button
                  type="button"
                  onClick={() => onIdentityInputChange('')}
                  className="px-3 py-2 rounded-xl text-xs font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  Auto
                </button>
              )}
            </div>
            <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              Resolved:{' '}
              <strong className="text-zinc-800 dark:text-zinc-200">
                {identity.resolvedHandle ?? 'Not detected'}
              </strong>
              {identity.resolvedFid && ` (FID ${identity.resolvedFid})`}
              <span className="block mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                Tip: you can enter multiple comma-separated handles if you renamed your account.
              </span>
            </p>
          </div>

          {senders.length > 0 && (
            <div>
              <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-2">
                Quick-pick from detected senders
              </div>
              <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                {senders.slice(0, 20).map((s) => {
                  const isSelected =
                    identity.resolvedHandle &&
                    normalizeHandle(identity.resolvedHandle) === s.normalized
                  return (
                    <button
                      key={s.normalized}
                      type="button"
                      onClick={() => onIdentityInputChange(formatHandle(s.handle))}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition cursor-pointer ${
                        isSelected
                          ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30'
                          : 'bg-zinc-50 dark:bg-zinc-900/70 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <span className="font-medium truncate">{s.handle}</span>
                      <span className="flex items-center gap-2 shrink-0 text-zinc-400">
                        <span>
                          {s.conversationCount} chats · {s.messageCount} msgs
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-violet-500" />}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-zinc-50 dark:bg-zinc-900/60 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
