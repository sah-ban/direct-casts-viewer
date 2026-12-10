import React, { useRef, useState } from 'react'
import {
  FileArchive,
  FolderOpen,
  Lock,
  MessageSquare,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react'
import { extractDroppedInput } from '../lib/drop'

interface ImportScreenProps {
  identityInput: string
  onIdentityInputChange: (value: string) => void
  onImportZip: (file: File) => Promise<void>
  onImportFiles: (files: File[]) => Promise<void>
  onLoadSample: () => void
  isLoading: boolean
  error: string | null
}

export const ImportScreen: React.FC<ImportScreenProps> = ({
  identityInput,
  onIdentityInputChange,
  onImportZip,
  onImportFiles,
  onLoadSample,
  isLoading,
  error,
}) => {
  const zipInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    if (isLoading) return

    const extracted = await extractDroppedInput(e.dataTransfer)
    if (!extracted) return

    if (extracted.kind === 'zip') {
      await onImportZip(extracted.file)
    } else {
      await onImportFiles(extracted.files)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10 bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="w-full max-w-2xl space-y-6">
        {/* Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-violet-500/10 text-violet-600 dark:text-violet-300 border border-violet-500/20">
            <Lock className="w-3.5 h-3.5" />
            100% Local &amp; Private — Parsed in your browser
          </div>
          <div className="flex items-center justify-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center shadow-lg shadow-violet-500/20 text-white">
              <MessageSquare className="w-6 h-6" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight">Direct Casts Viewer</h1>
          </div>
          <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-lg mx-auto">
            Import your exported Farcaster / Direct Casts <code className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-xs font-mono">.zip</code> archive
            or folder to browse <code className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-xs font-mono">inbox</code> and{' '}
            <code className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-xs font-mono">request</code> threads like a real chat app.
          </p>
        </div>

        {/* Identity Input */}
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 shadow-sm">
          <label
            htmlFor="identity-input"
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2"
          >
            <UserCheck className="w-3.5 h-3.5 text-violet-500" />
            Your FID or @handle (optional — auto-detected)
          </label>
          <input
            id="identity-input"
            type="text"
            value={identityInput}
            onChange={(e) => onIdentityInputChange(e.target.value)}
            placeholder="e.g. 268438 or @cashlessman.eth"
            className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500 transition"
          />
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            Used to align your sent messages on the right. You can change or pick your handle anytime after importing.
          </p>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`relative rounded-3xl border-2 border-dashed p-8 sm:p-10 text-center transition-all ${
            isDragging
              ? 'border-violet-500 bg-violet-500/10 scale-[1.01]'
              : 'border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 hover:border-violet-400 dark:hover:border-violet-500/60'
          }`}
        >
          <input
            ref={zipInputRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (file) await onImportZip(file)
              e.target.value = ''
            }}
          />
          <input
            ref={folderInputRef}
            type="file"
            webkitdirectory=""
            multiple
            className="hidden"
            onChange={async (e) => {
              const files = Array.from(e.target.files ?? [])
              if (files.length > 0) await onImportFiles(files)
              e.target.value = ''
            }}
          />

          <div className="mx-auto w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center mb-4">
            <Upload className={`w-7 h-7 ${isDragging ? 'text-violet-500 animate-bounce' : 'text-zinc-500 dark:text-zinc-400'}`} />
          </div>

          <h2 className="text-lg font-semibold mb-1">
            {isLoading ? 'Reading archive...' : 'Drop your export .zip or folder here'}
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mb-6">
            Supports nested structures like{' '}
            <code className="font-mono text-xs">/direct-casts/inbox/@balajis.eth (268438-37)/_chat.txt</code>
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => zipInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-violet-600 hover:bg-violet-500 text-white shadow-sm shadow-violet-600/20 transition cursor-pointer disabled:opacity-50"
            >
              <FileArchive className="w-4 h-4" />
              Select .zip file
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => folderInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 transition cursor-pointer disabled:opacity-50"
            >
              <FolderOpen className="w-4 h-4" />
              Select folder
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={onLoadSample}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 transition cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-amber-500" />
              Try sample archive
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Format notes */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/60 dark:bg-zinc-900/40 p-3">
            <div className="font-semibold text-zinc-800 dark:text-zinc-200 mb-1">Zero network calls</div>
            Everything is unzipped and parsed locally in memory. Nothing leaves your device.
          </div>
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/60 dark:bg-zinc-900/40 p-3">
            <div className="font-semibold text-zinc-800 dark:text-zinc-200 mb-1">UTC → Local time</div>
            Parses UTC timestamps from <code className="font-mono">_chat.txt</code> with a 1-click Local/UTC toggle.
          </div>
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/60 dark:bg-zinc-900/40 p-3">
            <div className="font-semibold text-zinc-800 dark:text-zinc-200 mb-1">Full-text search</div>
            Filter across <code className="font-mono">inbox</code>, <code className="font-mono">request</code>, handles, FIDs, and message content.
          </div>
        </div>
      </div>
    </div>
  )
}
