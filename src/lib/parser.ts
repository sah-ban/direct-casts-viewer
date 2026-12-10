import type { ChatMessage, FolderCategory } from '../types/chat'

const TIMESTAMP_WITH_SENDER_RE =
  /^\[(\d{4}-\d{2}-\d{2}),?\s+(\d{2}:\d{2}:\d{2})(?:\s*(?:UTC|Z))?\]\s+([^:\n]+?):\s?(.*)$/

const TIMESTAMP_ONLY_RE =
  /^\[(\d{4}-\d{2}-\d{2}),?\s+(\d{2}:\d{2}:\d{2})(?:\s*(?:UTC|Z))?\]\s+(.*)$/

const TRAILING_UTC_MARKER_RE = /\s*Times are in UTC\.?\s*$/i
const STANDALONE_UTC_MARKER_RE = /^Times are in UTC\.?$/i

export interface ParsedFolderInfo {
  title: string
  folderFids: string[]
  rawIdGroup?: string
}

export interface ParsedChatResult {
  messages: ChatMessage[]
  participants: string[]
  hasUtcMarker: boolean
}

/**
 * Normalizes a Farcaster handle or display name for case-insensitive comparison.
 */
export function normalizeHandle(handle: string): string {
  return handle.trim().replace(/^@+/, '').toLowerCase()
}

/**
 * Formats a handle consistently with a leading @ if it looks like a handle.
 */
export function formatHandle(handle: string): string {
  const trimmed = handle.trim()
  if (!trimmed) return ''
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`
}

/**
 * Parses a conversation folder name such as "@balajis.eth (268438-37)".
 */
export function parseFolderName(folderName: string): ParsedFolderInfo {
  const trimmed = folderName.trim()
  const match = trimmed.match(/^(.*?)\s*\(([^()]+)\)\s*$/)
  if (!match) {
    return {
      title: trimmed || 'Conversation',
      folderFids: [],
    }
  }

  const title = match[1].trim() || trimmed
  const rawIdGroup = match[2].trim()
  const parts = rawIdGroup
    .split(/[-_,\s]+/)
    .map((p) => p.trim())
    .filter(Boolean)

  const allNumeric = parts.length > 0 && parts.every((p) => /^\d+$/.test(p))
  return {
    title,
    folderFids: allNumeric ? parts : [],
    rawIdGroup,
  }
}

/**
 * Extracts the category folder (e.g. "inbox", "request") and conversation folder name
 * from a zip/directory path ending in _chat.txt.
 */
export function parseArchivePath(rawPath: string): {
  folder: FolderCategory
  conversationFolderName: string
  folderDir: string
} {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '')
  const segments = normalized.split('/').filter(Boolean)

  // Drop filename (_chat.txt)
  const dirSegments = segments.slice(0, -1)
  const folderDir = dirSegments.join('/')
  const conversationFolderName = dirSegments[dirSegments.length - 1] ?? 'Conversation'

  // Look at parent segments before the conversation folder to find category (inbox, request, etc.)
  const parentSegments = dirSegments.slice(0, -1)
  const ignoredRoots = new Set([
    'direct-casts',
    'direct_casts',
    'directcasts',
    'messages',
    'farcaster',
    'warpcast',
    'export',
  ])

  const meaningfulParents = parentSegments.filter(
    (seg) => !ignoredRoots.has(seg.toLowerCase()),
  )

  const rawCategory = (meaningfulParents[meaningfulParents.length - 1] ?? 'inbox').toLowerCase()

  let folder: FolderCategory = rawCategory
  if (rawCategory === 'requests' || rawCategory === 'request') {
    folder = 'request'
  } else if (rawCategory === 'inbox') {
    folder = 'inbox'
  } else if (rawCategory === 'archive' || rawCategory === 'archived') {
    folder = 'archived'
  } else if (rawCategory === 'spam') {
    folder = 'spam'
  }

  return {
    folder,
    conversationFolderName,
    folderDir,
  }
}

function parseUtcTimestamp(dateStr: string, timeStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number)
  const [hh, mm, ss] = timeStr.split(':').map(Number)
  return Date.UTC(y, m - 1, d, hh, mm, ss)
}

/**
 * Parses the raw text of a _chat.txt export file.
 * Handles standalone or concatenated "Times are in UTC." markers and multiline messages.
 */
export function parseChatText(rawText: string, conversationId = 'chat'): ParsedChatResult {
  let cleaned = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  let hasUtcMarker = false

  // Strip leading "Times are in UTC." line if present
  cleaned = cleaned.replace(/^Times are in UTC\.?\s*\n+/i, () => {
    hasUtcMarker = true
    return ''
  })

  // Strip trailing "Times are in UTC." whether on a new line or concatenated to the final line
  if (TRAILING_UTC_MARKER_RE.test(cleaned)) {
    cleaned = cleaned.replace(TRAILING_UTC_MARKER_RE, '')
    hasUtcMarker = true
  }

  const lines = cleaned.split('\n')
  const messages: ChatMessage[] = []
  const participantSet = new Set<string>()

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    if (STANDALONE_UTC_MARKER_RE.test(line.trim())) {
      hasUtcMarker = true
      continue
    }

    const senderMatch = line.match(TIMESTAMP_WITH_SENDER_RE)
    if (senderMatch) {
      const [, rawDate, rawTime, rawSender, body] = senderMatch
      const sender = rawSender.trim()
      participantSet.add(sender)
      messages.push({
        id: `${conversationId}-msg-${messages.length}`,
        timestampMs: parseUtcTimestamp(rawDate, rawTime),
        rawDate,
        rawTime,
        sender,
        text: body,
      })
      continue
    }

    const systemMatch = line.match(TIMESTAMP_ONLY_RE)
    if (systemMatch) {
      const [, rawDate, rawTime, body] = systemMatch
      messages.push({
        id: `${conversationId}-msg-${messages.length}`,
        timestampMs: parseUtcTimestamp(rawDate, rawTime),
        rawDate,
        rawTime,
        sender: 'System',
        text: body,
        isSystem: true,
      })
      continue
    }

    // Continuation of previous multiline message
    if (messages.length > 0) {
      const prev = messages[messages.length - 1]
      prev.text = prev.text.length > 0 ? `${prev.text}\n${line}` : line
    } else if (line.trim().length > 0) {
      // Leading un-timestamped note before any message
      messages.push({
        id: `${conversationId}-msg-${messages.length}`,
        timestampMs: 0,
        rawDate: '',
        rawTime: '',
        sender: 'System',
        text: line,
        isSystem: true,
      })
    }
  }

  // Trim trailing blank lines inside each message
  for (const msg of messages) {
    msg.text = msg.text.replace(/\n+$/, '')
  }

  return {
    messages,
    participants: Array.from(participantSet),
    hasUtcMarker,
  }
}
