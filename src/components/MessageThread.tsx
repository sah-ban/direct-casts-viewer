import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileCode2,
  MessageSquareText,
  Paperclip,
  Search,
  X,
} from 'lucide-react'
import type { ChatMessage, Conversation, IdentityConfig } from '../types/chat'
import { getFarcasterProfileUrl, getPeerFids, isMessageFromMe } from '../lib/identity'
import { formatHandle } from '../lib/parser'
import {
  conversationToMarkdown,
  formatDateDivider,
  formatFolderLabel,
  formatMessageTime,
  getAvatarGradient,
  getDateGroupKey,
  getInitials,
  type TimezoneMode,
} from '../lib/format'

interface MessageThreadProps {
  conversation: Conversation | null
  identity: IdentityConfig
  timezoneMode: TimezoneMode
  globalSearchQuery: string
  onSetIdentityHandle?: (handle: string) => void
  onBack?: () => void
}

const INITIAL_VISIBLE_MESSAGES = 300
const GROUP_WINDOW_MS = 5 * 60 * 1000
const URL_SPLIT_RE = /(https?:\/\/[^\s<>"']+)/g

function renderTextWithLinksAndHighlight(
  text: string,
  highlight: string,
): React.ReactNode {
  const parts = text.split(URL_SPLIT_RE)

  const highlightText = (segment: string, keyPrefix: string) => {
    if (!highlight.trim()) return segment
    const escaped = highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const regex = new RegExp(`(${escaped})`, 'gi')
    const chunks = segment.split(regex)
    return chunks.map((chunk, idx) =>
      idx % 2 === 1 ? (
        <mark
          key={`${keyPrefix}-h-${idx}`}
          className="bg-amber-300/80 text-zinc-950 rounded px-0.5"
        >
          {chunk}
        </mark>
      ) : (
        chunk
      ),
    )
  }

  return parts.map((part, idx) => {
    if (part.startsWith('http://') || part.startsWith('https://')) {
      return (
        <a
          key={`url-${idx}`}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-current/40 hover:decoration-current break-all"
        >
          {highlightText(part, `url-${idx}`)}
        </a>
      )
    }
    return <React.Fragment key={`txt-${idx}`}>{highlightText(part, `txt-${idx}`)}</React.Fragment>
  })
}

export const MessageThread: React.FC<MessageThreadProps> = ({
  conversation,
  identity,
  timezoneMode,
  globalSearchQuery,
  onSetIdentityHandle,
  onBack,
}) => {
  const [showSearch, setShowSearch] = useState(false)
  const [localQuery, setLocalQuery] = useState('')
  const [activeMatchIdx, setActiveMatchIdx] = useState(0)
  const [showRaw, setShowRaw] = useState(false)
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_MESSAGES)
  const bottomRef = useRef<HTMLDivElement>(null)
  const msgRefs = useRef<Map<string, HTMLDivElement>>(new Map())

  // Reset per-conversation view state when switching chats
  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_MESSAGES)
    setShowRaw(false)
    setLocalQuery('')
    setActiveMatchIdx(0)
    setShowSearch(false)
  }, [conversation?.id])

  // Auto-scroll to bottom when opening a conversation (unless jumping to a global search match)
  useEffect(() => {
    if (!conversation || showRaw) return
    if (!globalSearchQuery.trim()) {
      bottomRef.current?.scrollIntoView({ behavior: 'auto' })
    }
  }, [conversation?.id, showRaw, globalSearchQuery])

  const effectiveHighlight = (showSearch ? localQuery : '') || globalSearchQuery

  const matchingMessageIds = useMemo(() => {
    if (!conversation || !effectiveHighlight.trim()) return []
    const q = effectiveHighlight.trim().toLowerCase()
    return conversation.messages
      .filter((m) => m.text.toLowerCase().includes(q) || m.sender.toLowerCase().includes(q))
      .map((m) => m.id)
  }, [conversation, effectiveHighlight])

  // Ensure matched message is visible and scroll into view
  useEffect(() => {
    if (!conversation || matchingMessageIds.length === 0) return
    const clampedIdx = Math.min(activeMatchIdx, matchingMessageIds.length - 1)
    const targetId = matchingMessageIds[clampedIdx]
    const fullIndex = conversation.messages.findIndex((m) => m.id === targetId)
    if (fullIndex >= 0) {
      const neededVisible = conversation.messages.length - fullIndex
      if (neededVisible > visibleCount) {
        setVisibleCount(neededVisible)
      }
    }
    requestAnimationFrame(() => {
      const el = msgRefs.current.get(targetId)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }, [activeMatchIdx, matchingMessageIds, conversation, visibleCount])

  if (!conversation) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-zinc-50 dark:bg-zinc-950/60">
        <div className="w-14 h-14 rounded-2xl bg-zinc-200/70 dark:bg-zinc-900 flex items-center justify-center mb-4 text-zinc-400">
          <MessageSquareText className="w-7 h-7" />
        </div>
        <h2 className="text-base font-semibold text-zinc-800 dark:text-zinc-200">
          Select a conversation
        </h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm">
          Choose any thread from the sidebar to read messages, inspect timestamps, or search history.
        </p>
      </div>
    )
  }

  const totalMessages = conversation.messages.length
  const hiddenCount = Math.max(0, totalMessages - visibleCount)
  const visibleMessages = conversation.messages.slice(hiddenCount)
  const peerFids = getPeerFids(conversation, identity.resolvedFid)
  const farcasterUrl = getFarcasterProfileUrl(conversation, identity)

  const handleExportMarkdown = () => {
    const md = conversationToMarkdown(conversation, timezoneMode)
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${conversation.title.replace(/[^a-zA-Z0-9._-]+/g, '_')}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  const stepMatch = (delta: number) => {
    if (matchingMessageIds.length === 0) return
    setActiveMatchIdx((prev) => (prev + delta + matchingMessageIds.length) % matchingMessageIds.length)
  }

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-zinc-50 dark:bg-zinc-900/40">
      {/* Chat Header */}
      <header className="px-4 py-3 bg-white dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="md:hidden p-1.5 -ml-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-300 cursor-pointer"
              aria-label="Back to conversations"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <div
            className={`w-10 h-10 rounded-full bg-gradient-to-br ${getAvatarGradient(conversation.title)} flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-sm`}
          >
            {getInitials(conversation.title)}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-sm sm:text-base truncate text-zinc-900 dark:text-zinc-100">
                {conversation.title}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                  conversation.folder === 'request'
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {formatFolderLabel(conversation.folder)}
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              {totalMessages.toLocaleString()} {totalMessages === 1 ? 'message' : 'messages'}
              {peerFids.length > 0 && ` · Peer FID ${peerFids.join(', ')}`}
              {conversation.participants.length > 0 &&
                ` · ${conversation.participants.join(', ')}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {farcasterUrl && (
            <a
              href={farcasterUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open profile in Farcaster"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-violet-500/10 text-violet-600 dark:text-violet-400 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Farcaster</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => {
              setShowSearch((s) => !s)
              setActiveMatchIdx(0)
            }}
            title="Search in conversation"
            className={`p-2 rounded-lg text-xs font-medium transition cursor-pointer ${
              showSearch
                ? 'bg-violet-500/15 text-violet-600 dark:text-violet-300'
                : 'hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowRaw((r) => !r)}
            title="Toggle raw _chat.txt view"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              showRaw
                ? 'bg-violet-500/15 text-violet-600 dark:text-violet-300'
                : 'hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
            }`}
          >
            <FileCode2 className="w-4 h-4" />
            <span className="hidden sm:inline">Raw</span>
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            title="Export conversation as Markdown"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-400 transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </header>

      {/* In-chat Search Bar */}
      {showSearch && !showRaw && (
        <div className="px-4 py-2 bg-white dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
          <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={localQuery}
            onChange={(e) => {
              setLocalQuery(e.target.value)
              setActiveMatchIdx(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') stepMatch(e.shiftKey ? -1 : 1)
              if (e.key === 'Escape') setShowSearch(false)
            }}
            placeholder="Find in this conversation..."
            className="flex-1 bg-transparent text-xs focus:outline-none"
          />
          {localQuery && (
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              {matchingMessageIds.length === 0
                ? '0 matches'
                : `${Math.min(activeMatchIdx + 1, matchingMessageIds.length)} / ${matchingMessageIds.length}`}
            </span>
          )}
          <button
            type="button"
            onClick={() => stepMatch(-1)}
            disabled={matchingMessageIds.length === 0}
            className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => stepMatch(1)}
            disabled={matchingMessageIds.length === 0}
            className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSearch(false)
              setLocalQuery('')
            }}
            className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Raw View or Bubble Stream */}
      {showRaw ? (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-3xl mx-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4">
            <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mb-3 pb-2 border-b border-zinc-200 dark:border-zinc-800">
              {conversation.sourcePath}
            </div>
            <pre className="text-xs font-mono whitespace-pre-wrap break-words text-zinc-800 dark:text-zinc-200 leading-relaxed">
              {conversation.rawText}
            </pre>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4">
          <div className="max-w-3xl mx-auto space-y-1">
            {hiddenCount > 0 && (
              <div className="flex justify-center pb-4">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + 300)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-violet-500/50 text-zinc-700 dark:text-zinc-200 shadow-sm cursor-pointer transition"
                >
                  Load earlier messages ({hiddenCount.toLocaleString()} hidden)
                </button>
              </div>
            )}

            {visibleMessages.map((msg: ChatMessage, idx: number) => {
              const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null
              const nextMsg =
                idx < visibleMessages.length - 1 ? visibleMessages[idx + 1] : null

              const dateKey = getDateGroupKey(msg.timestampMs, timezoneMode)
              const prevDateKey = prevMsg
                ? getDateGroupKey(prevMsg.timestampMs, timezoneMode)
                : null
              const showDateDivider = dateKey !== prevDateKey

              const isMe = isMessageFromMe(msg, conversation, identity)
              const isMatched =
                matchingMessageIds.length > 0 &&
                matchingMessageIds[Math.min(activeMatchIdx, matchingMessageIds.length - 1)] ===
                  msg.id

              const sameSenderAsPrev =
                !showDateDivider &&
                prevMsg &&
                !prevMsg.isSystem &&
                !msg.isSystem &&
                prevMsg.sender === msg.sender &&
                msg.timestampMs - prevMsg.timestampMs <= GROUP_WINDOW_MS

              const sameSenderAsNext =
                nextMsg &&
                !nextMsg.isSystem &&
                !msg.isSystem &&
                nextMsg.sender === msg.sender &&
                getDateGroupKey(nextMsg.timestampMs, timezoneMode) === dateKey &&
                nextMsg.timestampMs - msg.timestampMs <= GROUP_WINDOW_MS

              return (
                <React.Fragment key={msg.id}>
                  {showDateDivider && (
                    <div className="flex justify-center py-3">
                      <span className="px-3 py-1 rounded-full text-[11px] font-medium bg-zinc-200/80 dark:bg-zinc-800/90 text-zinc-600 dark:text-zinc-400">
                        {formatDateDivider(msg.timestampMs, timezoneMode)}
                      </span>
                    </div>
                  )}

                  {msg.isSystem ? (
                    <div className="flex justify-center py-1.5">
                      <span className="px-3 py-1 rounded-lg text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-200/50 dark:bg-zinc-800/50">
                        {msg.text}
                      </span>
                    </div>
                  ) : (
                    <div
                      ref={(el) => {
                        if (el) msgRefs.current.set(msg.id, el)
                        else msgRefs.current.delete(msg.id)
                      }}
                      className={`group/sender flex flex-col ${isMe ? 'items-end' : 'items-start'} ${
                        sameSenderAsPrev ? 'mt-0.5' : 'mt-3'
                      }`}
                    >
                      {!sameSenderAsPrev && (
                        <div className="flex items-center gap-2 px-1 mb-1">
                          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            {msg.sender}
                          </span>
                          {!isMe && onSetIdentityHandle && (
                            <button
                              type="button"
                              onClick={() => onSetIdentityHandle(formatHandle(msg.sender))}
                              title={`Align ${msg.sender} messages to the right as You`}
                              className="opacity-0 group-hover/sender:opacity-100 focus:opacity-100 text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 hover:bg-violet-500/20 hover:text-violet-600 dark:hover:text-violet-300 text-zinc-500 dark:text-zinc-400 transition cursor-pointer"
                            >
                              Set as me
                            </button>
                          )}
                        </div>
                      )}

                      <div
                        className={`group relative max-w-[85%] sm:max-w-[75%] px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-xs transition ${
                          isMe
                            ? 'bg-violet-600 text-white rounded-2xl rounded-tr-sm'
                            : 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200/70 dark:border-zinc-700/60 rounded-2xl rounded-tl-sm'
                        } ${isMatched ? 'ring-2 ring-amber-400 ring-offset-2 dark:ring-offset-zinc-900' : ''}`}
                      >
                        {renderTextWithLinksAndHighlight(msg.text, effectiveHighlight)}

                        <span
                          className={`inline-block ml-2 text-[10px] align-bottom select-none ${
                            isMe
                              ? 'text-violet-200/90'
                              : 'text-zinc-400 dark:text-zinc-500'
                          } ${sameSenderAsNext ? 'opacity-70' : 'opacity-90'}`}
                          title={
                            msg.rawDate
                              ? `Raw UTC: ${msg.rawDate} ${msg.rawTime}`
                              : undefined
                          }
                        >
                          {formatMessageTime(msg.timestampMs, timezoneMode)}
                        </span>
                      </div>
                    </div>
                  )}
                </React.Fragment>
              )
            })}

            {/* Sibling attachments if present in folder */}
            {conversation.attachments.length > 0 && (
              <div className="pt-6">
                <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-3">
                    <Paperclip className="w-3.5 h-3.5" />
                    Folder media ({conversation.attachments.length})
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {conversation.attachments.map((att) => (
                      <a
                        key={att.path}
                        href={att.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900"
                      >
                        {att.mimeType.startsWith('image/') ? (
                          <img
                            src={att.url}
                            alt={att.name}
                            className="w-full h-32 object-cover group-hover:scale-105 transition"
                          />
                        ) : (
                          <div className="h-32 flex items-center justify-center p-2 text-xs text-zinc-500 text-center break-all">
                            {att.name}
                          </div>
                        )}
                        <div className="px-2 py-1 text-[11px] truncate text-zinc-600 dark:text-zinc-400">
                          {att.name}
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div ref={bottomRef} className="h-2" />
          </div>
        </div>
      )}

      {/* Read-only footer */}
      <footer className="px-4 py-2 bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-400 dark:text-zinc-500 flex items-center justify-between gap-2 shrink-0">
        <span className="truncate">Archive path: {conversation.sourcePath}</span>
        <span className="shrink-0">
          Display: {timezoneMode === 'utc' ? 'UTC' : 'Local time'}
          {conversation.hasUtcMarker ? ' (source UTC)' : ''}
        </span>
      </footer>
    </div>
  )
}
