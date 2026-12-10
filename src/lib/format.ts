import type { ChatMessage, Conversation } from '../types/chat'

export type TimezoneMode = 'local' | 'utc'

/**
 * Formats a UTC epoch timestamp as HH:MM (or HH:MM:SS) in either Local or UTC timezone.
 */
export function formatMessageTime(
  timestampMs: number,
  mode: TimezoneMode,
  includeSeconds = false,
): string {
  if (!timestampMs) return ''
  const date = new Date(timestampMs)
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: false,
    timeZone: mode === 'utc' ? 'UTC' : undefined,
  }).format(date)
}

/**
 * Formats a date key (e.g. "2026-12-09") in either Local or UTC timezone for date divider pills.
 */
export function getDateGroupKey(timestampMs: number, mode: TimezoneMode): string {
  if (!timestampMs) return 'Unknown date'
  const date = new Date(timestampMs)
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: mode === 'utc' ? 'UTC' : undefined,
  }).format(date)
}

/**
 * Formats a human-readable date divider label, e.g. "Wed, Dec 9, 2026".
 */
export function formatDateDivider(timestampMs: number, mode: TimezoneMode): string {
  if (!timestampMs) return 'Undated'
  const date = new Date(timestampMs)
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: mode === 'utc' ? 'UTC' : undefined,
  }).format(date)
}

/**
 * Formats a compact timestamp for the conversation sidebar list.
 */
export function formatSidebarTimestamp(
  timestampMs: number,
  mode: TimezoneMode,
): string {
  if (!timestampMs) return ''
  const date = new Date(timestampMs)
  const now = new Date()
  const sameYear =
    mode === 'utc'
      ? date.getUTCFullYear() === now.getUTCFullYear()
      : date.getFullYear() === now.getFullYear()

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: '2-digit' }),
    timeZone: mode === 'utc' ? 'UTC' : undefined,
  }).format(date)
}

/**
 * Generates a deterministic gradient class pair from a conversation title / handle.
 */
const AVATAR_GRADIENTS = [
  'from-violet-500 to-fuchsia-600',
  'from-sky-500 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-cyan-500 to-blue-600',
]

export function getAvatarGradient(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length]
}

export function getInitials(title: string): string {
  const clean = title.replace(/^@+/, '').trim()
  if (!clean) return '?'
  const parts = clean.split(/[\s._-]+/).filter(Boolean)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }
  return clean.slice(0, 2).toUpperCase()
}

export function formatFolderLabel(folder: string): string {
  if (folder === 'inbox') return 'Inbox'
  if (folder === 'request') return 'Requests'
  if (folder === 'archived') return 'Archived'
  if (folder === 'spam') return 'Spam'
  return folder.charAt(0).toUpperCase() + folder.slice(1)
}

/**
 * Exports a conversation as clean Markdown text for saving/sharing.
 */
export function conversationToMarkdown(
  conv: Conversation,
  mode: TimezoneMode,
): string {
  const header = [
    `# ${conv.title}`,
    `- Folder: ${conv.folder}`,
    conv.folderFids.length > 0 ? `- FIDs: ${conv.folderFids.join(', ')}` : null,
    `- Messages: ${conv.messages.length}`,
    `- Timezone: ${mode === 'utc' ? 'UTC' : 'Local'}`,
    '',
    '---',
    '',
  ]
    .filter((line) => line !== null)
    .join('\n')

  const lines = conv.messages.map((m: ChatMessage) => {
    const time = m.timestampMs
      ? `${getDateGroupKey(m.timestampMs, mode)} ${formatMessageTime(m.timestampMs, mode, true)}`
      : ''
    return `[${time}] **${m.sender}**: ${m.text}`
  })

  return `${header}${lines.join('\n')}\n`
}
