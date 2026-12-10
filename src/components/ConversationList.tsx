import React, { useMemo } from 'react'
import {
  ArrowUpDown,
  Clock,
  ExternalLink,
  FolderArchive,
  Inbox,
  MailQuestion,
  Moon,
  Search,
  Settings2,
  Sun,
  Upload,
  X,
} from 'lucide-react'
import type {
  Conversation,
  FolderCategory,
  IdentityConfig,
  LoadedArchive,
} from '../types/chat'
import { getFarcasterProfileUrl, isMessageFromMe } from '../lib/identity'
import {
  formatFolderLabel,
  formatSidebarTimestamp,
  getAvatarGradient,
  getInitials,
  type TimezoneMode,
} from '../lib/format'

export type SortMode = 'recent' | 'oldest' | 'messages' | 'alpha'

interface ConversationListProps {
  archive: LoadedArchive
  identity: IdentityConfig
  selectedId: string | null
  onSelect: (id: string) => void
  activeFolder: 'all' | FolderCategory
  onFolderChange: (folder: 'all' | FolderCategory) => void
  searchQuery: string
  onSearchChange: (q: string) => void
  sortMode: SortMode
  onSortModeChange: (mode: SortMode) => void
  timezoneMode: TimezoneMode
  onToggleTimezone: () => void
  theme: 'dark' | 'light'
  onToggleTheme: () => void
  onOpenSettings: () => void
  onResetArchive: () => void
}

export const ConversationList: React.FC<ConversationListProps> = ({
  archive,
  identity,
  selectedId,
  onSelect,
  activeFolder,
  onFolderChange,
  searchQuery,
  onSearchChange,
  sortMode,
  onSortModeChange,
  timezoneMode,
  onToggleTimezone,
  theme,
  onToggleTheme,
  onOpenSettings,
  onResetArchive,
}) => {
  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = { all: archive.conversations.length }
    for (const c of archive.conversations) {
      counts[c.folder] = (counts[c.folder] ?? 0) + 1
    }
    return counts
  }, [archive.conversations])

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    const matches = archive.conversations
      .filter((conv) => activeFolder === 'all' || conv.folder === activeFolder)
      .map((conv) => {
        if (!q) return { conv, matchCount: 0, matchedSnippet: null as string | null }

        const headerHit =
          conv.title.toLowerCase().includes(q) ||
          conv.folderName.toLowerCase().includes(q) ||
          conv.participants.some((p) => p.toLowerCase().includes(q)) ||
          conv.folderFids.some((f) => f.includes(q))

        let matchCount = 0
        let matchedSnippet: string | null = null
        for (const msg of conv.messages) {
          if (msg.text.toLowerCase().includes(q)) {
            matchCount += 1
            if (!matchedSnippet) matchedSnippet = msg.text
          }
        }

        if (!headerHit && matchCount === 0) return null
        return { conv, matchCount, matchedSnippet }
      })
      .filter((item): item is { conv: Conversation; matchCount: number; matchedSnippet: string | null } =>
        Boolean(item),
      )

    matches.sort((a, b) => {
      switch (sortMode) {
        case 'oldest':
          return a.conv.lastMessageAt - b.conv.lastMessageAt
        case 'messages':
          return b.conv.messages.length - a.conv.messages.length
        case 'alpha':
          return a.conv.title.localeCompare(b.conv.title)
        case 'recent':
        default:
          return b.conv.lastMessageAt - a.conv.lastMessageAt
      }
    })

    return matches
  }, [archive.conversations, activeFolder, searchQuery, sortMode])

  const getFolderIcon = (folder: string) => {
    if (folder === 'inbox') return <Inbox className="w-3.5 h-3.5" />
    if (folder === 'request') return <MailQuestion className="w-3.5 h-3.5" />
    return <FolderArchive className="w-3.5 h-3.5" />
  }

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-zinc-950 border-r border-zinc-200 dark:border-zinc-800">
      {/* Top Bar */}
      <div className="px-4 pt-4 pb-3 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-bold text-base truncate flex items-center gap-2">
              Direct Casts
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                {archive.conversations.length}
              </span>
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate" title={archive.name}>
              {archive.name} · {archive.totalMessages.toLocaleString()} msgs
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleTimezone}
              title={`Timestamps shown in ${timezoneMode === 'utc' ? 'UTC' : 'Local time'}. Click to switch.`}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-300 cursor-pointer transition"
            >
              <Clock className="w-3.5 h-3.5" />
              {timezoneMode === 'utc' ? 'UTC' : 'Local'}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-400 cursor-pointer transition"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              title="Identity & viewer settings"
              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-400 cursor-pointer transition"
            >
              <Settings2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onResetArchive}
              title="Import another archive"
              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-400 cursor-pointer transition"
            >
              <Upload className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Active Identity Pill */}
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800 hover:border-violet-500/40 transition cursor-pointer"
        >
          <span className="text-zinc-500 dark:text-zinc-400">
            Viewing as{' '}
            <strong className="text-zinc-900 dark:text-zinc-100 font-semibold">
              {identity.resolvedHandle ?? 'Unknown handle'}
            </strong>
            {identity.resolvedFid && (
              <span className="text-zinc-400 dark:text-zinc-500"> · FID {identity.resolvedFid}</span>
            )}
          </span>
          <span className="text-violet-600 dark:text-violet-400 font-medium">Change</span>
        </button>

        {/* Search + Sort */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search chats or messages..."
              className="w-full pl-8 pr-7 py-2 rounded-xl text-xs bg-zinc-100 dark:bg-zinc-900 border border-transparent focus:border-violet-500/50 focus:bg-white dark:focus:bg-zinc-950 focus:outline-none transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="relative">
            <select
              aria-label="Sort conversations"
              value={sortMode}
              onChange={(e) => onSortModeChange(e.target.value as SortMode)}
              className="appearance-none pl-2.5 pr-6 py-2 rounded-xl text-xs bg-zinc-100 dark:bg-zinc-900 border border-transparent focus:border-violet-500/50 focus:outline-none cursor-pointer text-zinc-700 dark:text-zinc-300"
            >
              <option value="recent">Recent</option>
              <option value="oldest">Oldest</option>
              <option value="messages">Most msgs</option>
              <option value="alpha">A–Z</option>
            </select>
            <ArrowUpDown className="w-3 h-3 text-zinc-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* Folder Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(['all', ...archive.folders] as const).map((folder) => {
            const isActive = activeFolder === folder
            const count = folderCounts[folder] ?? 0
            return (
              <button
                key={folder}
                type="button"
                onClick={() => onFolderChange(folder)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                  isActive
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                }`}
              >
                {folder !== 'all' && getFolderIcon(folder)}
                <span>{folder === 'all' ? 'All' : formatFolderLabel(folder)}</span>
                <span
                  className={`text-[10px] px-1 rounded ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Conversation Items */}
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-900">
        {filteredConversations.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
            No conversations match your current filter.
          </div>
        ) : (
          filteredConversations.map(({ conv, matchCount, matchedSnippet }) => {
            const isSelected = conv.id === selectedId
            const lastMsg = conv.messages[conv.messages.length - 1]
            const lastFromMe = lastMsg ? isMessageFromMe(lastMsg, conv, identity) : false

            const previewText = matchedSnippet
              ? matchedSnippet
              : lastMsg
                ? `${lastFromMe ? 'You: ' : ''}${lastMsg.text}`
                : 'No messages'
            const farcasterUrl = getFarcasterProfileUrl(conv, identity)

            return (
              <div
                key={conv.id}
                className={`group relative flex items-start border-l-2 transition ${
                  isSelected
                    ? 'bg-violet-500/10 dark:bg-violet-500/15 border-l-violet-500'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/60 border-l-transparent'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(conv.id)}
                  className="w-full text-left px-3.5 py-3 flex items-start gap-3 cursor-pointer"
                >
                  <div
                    className={`w-10 h-10 rounded-full bg-gradient-to-br ${getAvatarGradient(conv.title)} flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-sm`}
                  >
                    {getInitials(conv.title)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm truncate text-zinc-900 dark:text-zinc-100">
                        {conv.title}
                      </span>
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500 shrink-0">
                        {formatSidebarTimestamp(conv.lastMessageAt, timezoneMode)}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5 pr-6">
                      {previewText}
                    </p>

                    <div className="flex items-center gap-1.5 mt-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          conv.folder === 'request'
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {formatFolderLabel(conv.folder)}
                      </span>
                      <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                        {conv.messages.length} {conv.messages.length === 1 ? 'msg' : 'msgs'}
                      </span>
                      {matchCount > 0 && (
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-600 dark:text-violet-300">
                          {matchCount} {matchCount === 1 ? 'match' : 'matches'}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {farcasterUrl && (
                  <a
                    href={farcasterUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title={`Open ${conv.title} in Farcaster`}
                    aria-label={`Open ${conv.title} in Farcaster`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute right-2.5 bottom-2.5 p-1.5 rounded-lg bg-white/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-violet-600 dark:text-zinc-400 dark:hover:text-violet-400 shadow-xs transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )
          })
        )}
      </div>
    </aside>
  )
}
