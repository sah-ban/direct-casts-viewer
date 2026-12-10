import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { importFileList, importZipFile, revokeArchiveUrls } from './lib/archive'
import { extractDroppedInput } from './lib/drop'
import type { TimezoneMode } from './lib/format'
import { collectSenders, resolveIdentity } from './lib/identity'
import { createSampleArchive } from './lib/sample'
import type { FolderCategory, LoadedArchive } from './types/chat'
import { ConfirmLeaveModal } from './components/ConfirmLeaveModal'
import { ConversationList, type SortMode } from './components/ConversationList'
import { ImportScreen } from './components/ImportScreen'
import { MessageThread } from './components/MessageThread'
import { SettingsModal } from './components/SettingsModal'

const STORAGE_IDENTITY_KEY = 'dc-viewer:identity'
const STORAGE_THEME_KEY = 'dc-viewer:theme'
const STORAGE_TZ_KEY = 'dc-viewer:tz'

export function App() {
  const [archive, setArchive] = useState<LoadedArchive | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [activeFolder, setActiveFolder] = useState<'all' | FolderCategory>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortMode, setSortMode] = useState<SortMode>('recent')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [mobileShowThread, setMobileShowThread] = useState(false)
  const [leavePromptMode, setLeavePromptMode] = useState<'reset' | 'back' | null>(null)
  const hasHistoryGuardRef = useRef(false)

  const [identityInput, setIdentityInput] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_IDENTITY_KEY) ?? ''
    } catch {
      return ''
    }
  })

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY)
      return saved === 'light' ? 'light' : 'dark'
    } catch {
      return 'dark'
    }
  })

  const [timezoneMode, setTimezoneMode] = useState<TimezoneMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TZ_KEY)
      return saved === 'utc' ? 'utc' : 'local'
    } catch {
      return 'local'
    }
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme)
    } catch {
      // ignore storage errors
    }
  }, [theme])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_IDENTITY_KEY, identityInput)
    } catch {
      // ignore storage errors
    }
  }, [identityInput])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TZ_KEY, timezoneMode)
    } catch {
      // ignore storage errors
    }
  }, [timezoneMode])

  useEffect(() => {
    return () => {
      revokeArchiveUrls(archive)
    }
  }, [archive])

  const loadArchive = (next: LoadedArchive) => {
    setArchive((prev) => {
      revokeArchiveUrls(prev)
      return next
    })
    setSelectedId(next.conversations[0]?.id ?? null)
    setActiveFolder('all')
    setSearchQuery('')
    setMobileShowThread(false)
    setError(null)
  }

  const handleImportZip = async (file: File) => {
    setIsLoading(true)
    setError(null)
    try {
      const loaded = await importZipFile(file)
      loadArchive(loaded)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to read zip archive.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleImportFiles = async (files: File[]) => {
    setIsLoading(true)
    setError(null)
    try {
      const loaded = await importFileList(files)
      loadArchive(loaded)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to read selected folder.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleLoadSample = () => {
    const sample = createSampleArchive()
    if (!identityInput.trim()) {
      setIdentityInput('268438')
    }
    loadArchive(sample)
  }

  const performResetArchive = useCallback(() => {
    setArchive((prev) => {
      revokeArchiveUrls(prev)
      return null
    })
    setSelectedId(null)
    setError(null)
    setMobileShowThread(false)
    setLeavePromptMode(null)
  }, [])

  // Warn before closing tab or refreshing while an archive is loaded
  useEffect(() => {
    if (!archive) return

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [archive])

  // Intercept browser Back navigation while an archive is loaded
  useEffect(() => {
    if (!archive) {
      hasHistoryGuardRef.current = false
      return
    }

    if (!hasHistoryGuardRef.current) {
      window.history.pushState({ dcViewerGuard: true }, '')
      hasHistoryGuardRef.current = true
    }

    const handlePopState = () => {
      hasHistoryGuardRef.current = false

      if (window.innerWidth < 768 && mobileShowThread) {
        setMobileShowThread(false)
        window.history.pushState({ dcViewerGuard: true }, '')
        hasHistoryGuardRef.current = true
        return
      }

      setLeavePromptMode('back')
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [archive, mobileShowThread])

  const handleStayInArchive = () => {
    if (leavePromptMode === 'back' && !hasHistoryGuardRef.current) {
      window.history.pushState({ dcViewerGuard: true }, '')
      hasHistoryGuardRef.current = true
    }
    setLeavePromptMode(null)
  }

  const handleResetArchive = () => {
    setLeavePromptMode('reset')
  }

  const identity = useMemo(
    () => resolveIdentity(archive?.conversations ?? [], identityInput),
    [archive, identityInput],
  )

  const senders = useMemo(
    () => collectSenders(archive?.conversations ?? []),
    [archive],
  )

  const selectedConversation = useMemo(
    () => archive?.conversations.find((c) => c.id === selectedId) ?? null,
    [archive, selectedId],
  )

  const handleWindowDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    if (!archive) return
    e.preventDefault()
    const extracted = await extractDroppedInput(e.dataTransfer)
    if (!extracted) return
    if (extracted.kind === 'zip') {
      await handleImportZip(extracted.file)
    } else {
      await handleImportFiles(extracted.files)
    }
  }

  if (!archive) {
    return (
      <ImportScreen
        identityInput={identityInput}
        onIdentityInputChange={setIdentityInput}
        onImportZip={handleImportZip}
        onImportFiles={handleImportFiles}
        onLoadSample={handleLoadSample}
        isLoading={isLoading}
        error={error}
      />
    )
  }

  return (
    <div
      className="h-screen w-screen overflow-hidden flex bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleWindowDrop}
    >
      {/* Sidebar */}
      <div
        className={`w-full md:w-[340px] lg:w-[380px] shrink-0 h-full ${
          mobileShowThread ? 'hidden md:block' : 'block'
        }`}
      >
        <ConversationList
          archive={archive}
          identity={identity}
          selectedId={selectedId}
          onSelect={(id) => {
            setSelectedId(id)
            setMobileShowThread(true)
          }}
          activeFolder={activeFolder}
          onFolderChange={setActiveFolder}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          sortMode={sortMode}
          onSortModeChange={setSortMode}
          timezoneMode={timezoneMode}
          onToggleTimezone={() =>
            setTimezoneMode((m) => (m === 'local' ? 'utc' : 'local'))
          }
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onResetArchive={handleResetArchive}
        />
      </div>

      {/* Main Message Pane */}
      <div
        className={`flex-1 min-w-0 h-full flex ${
          mobileShowThread ? 'flex' : 'hidden md:flex'
        }`}
      >
        <MessageThread
          conversation={selectedConversation}
          identity={identity}
          timezoneMode={timezoneMode}
          globalSearchQuery={searchQuery}
          onSetIdentityHandle={(handle) => setIdentityInput(handle)}
          onBack={() => setMobileShowThread(false)}
        />
      </div>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        identityInput={identityInput}
        onIdentityInputChange={setIdentityInput}
        identity={identity}
        senders={senders}
      />

      <ConfirmLeaveModal
        isOpen={leavePromptMode !== null}
        archiveName={archive.name}
        onStay={handleStayInArchive}
        onConfirmLeave={performResetArchive}
      />
    </div>
  )
}

export default App
