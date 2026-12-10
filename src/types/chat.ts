export type FolderCategory = 'inbox' | 'request' | 'archived' | 'spam' | 'other' | string

export interface ChatMessage {
  id: string
  /** UTC epoch milliseconds */
  timestampMs: number
  /** Raw date string from file, e.g. 2026-12-09 */
  rawDate: string
  /** Raw time string from file, e.g. 10:15:42 */
  rawTime: string
  /** Sender handle or name, e.g. @cashlessman.eth */
  sender: string
  /** Message body (supports multiline) */
  text: string
  /** Whether this line is a non-user system/notice line */
  isSystem?: boolean
  /** Optional matched attachment filename in the same conversation folder */
  attachmentName?: string
}

export interface ConversationAttachment {
  name: string
  path: string
  mimeType: string
  url: string
  size: number
}

export interface Conversation {
  id: string
  /** Original path of _chat.txt inside the archive */
  sourcePath: string
  /** Folder category (inbox, request, etc.) */
  folder: FolderCategory
  /** Raw folder name, e.g. "@balajis.eth (268438-37)" */
  folderName: string
  /** Display title without trailing IDs, e.g. "@balajis.eth" */
  title: string
  /** Extracted numeric FIDs from trailing parentheses, e.g. ["268438", "37"] */
  folderFids: string[]
  /** Raw text inside trailing parentheses if present */
  rawIdGroup?: string
  /** Distinct message senders observed in this conversation */
  participants: string[]
  messages: ChatMessage[]
  /** Original raw text of _chat.txt */
  rawText: string
  /** Media/files found in the same folder as _chat.txt */
  attachments: ConversationAttachment[]
  /** Timestamp of latest message, or 0 if empty */
  lastMessageAt: number
  /** Whether "Times are in UTC." marker was detected */
  hasUtcMarker: boolean
}

export interface IdentityConfig {
  /** User-supplied FID or handle (e.g. "268438" or "@cashlessman.eth") */
  userInput: string
  /** Resolved numeric FID (from userInput or auto-detected) */
  resolvedFid: string | null
  /** Resolved handle (from userInput or inferred from non-peer senders) */
  resolvedHandle: string | null
  /** Whether the handle was manually chosen vs auto-detected */
  isManualHandle: boolean
}

export interface LoadedArchive {
  name: string
  sourceType: 'zip' | 'folder' | 'sample'
  loadedAt: number
  conversations: Conversation[]
  /** Total messages across all conversations */
  totalMessages: number
  /** Folder names found, ordered nicely */
  folders: FolderCategory[]
}
