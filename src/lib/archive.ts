import JSZip from 'jszip'
import type {
  Conversation,
  ConversationAttachment,
  FolderCategory,
  LoadedArchive,
} from '../types/chat'
import { parseArchivePath, parseChatText, parseFolderName } from './parser'

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  pdf: 'application/pdf',
}

function guessMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  return MIME_BY_EXT[ext] ?? 'application/octet-stream'
}

function isIgnoredArchiveEntry(path: string): boolean {
  const norm = path.replace(/\\/g, '/')
  return (
    norm.includes('__MACOSX/') ||
    norm.endsWith('/.DS_Store') ||
    norm === '.DS_Store' ||
    norm.endsWith('/Thumbs.db')
  )
}

function isChatTxtEntry(path: string): boolean {
  const base = path.replace(/\\/g, '/').split('/').pop()?.toLowerCase()
  return base === '_chat.txt' || base === 'chat.txt'
}

function sortFolders(folders: FolderCategory[]): FolderCategory[] {
  const order: Record<string, number> = {
    inbox: 0,
    request: 1,
    archived: 2,
    spam: 3,
    other: 4,
  }
  return [...folders].sort((a, b) => {
    const oa = order[a] ?? 10
    const ob = order[b] ?? 10
    if (oa !== ob) return oa - ob
    return a.localeCompare(b)
  })
}

function buildConversation(
  id: string,
  sourcePath: string,
  rawText: string,
  attachments: ConversationAttachment[],
): Conversation {
  const { folder, conversationFolderName } = parseArchivePath(sourcePath)
  const { title, folderFids, rawIdGroup } = parseFolderName(conversationFolderName)
  const { messages, participants, hasUtcMarker } = parseChatText(rawText, id)

  let lastMessageAt = 0
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].timestampMs > 0) {
      lastMessageAt = messages[i].timestampMs
      break
    }
  }

  return {
    id,
    sourcePath,
    folder,
    folderName: conversationFolderName,
    title,
    folderFids,
    rawIdGroup,
    participants,
    messages,
    rawText,
    attachments,
    lastMessageAt,
    hasUtcMarker,
  }
}

function finalizeArchive(
  name: string,
  sourceType: LoadedArchive['sourceType'],
  conversations: Conversation[],
): LoadedArchive {
  const sortedConversations = [...conversations].sort(
    (a, b) => b.lastMessageAt - a.lastMessageAt || a.title.localeCompare(b.title),
  )

  const folderSet = new Set<FolderCategory>()
  let totalMessages = 0
  for (const conv of sortedConversations) {
    folderSet.add(conv.folder)
    totalMessages += conv.messages.length
  }

  return {
    name,
    sourceType,
    loadedAt: Date.now(),
    conversations: sortedConversations,
    totalMessages,
    folders: sortFolders(Array.from(folderSet)),
  }
}

/**
 * Revokes all object URLs held by attachments in an archive to prevent memory leaks.
 */
export function revokeArchiveUrls(archive: LoadedArchive | null): void {
  if (!archive) return
  for (const conv of archive.conversations) {
    for (const att of conv.attachments) {
      if (att.url.startsWith('blob:')) {
        URL.revokeObjectURL(att.url)
      }
    }
  }
}

/**
 * Parses a .zip File containing exported Direct Casts (_chat.txt files).
 */
export async function importZipFile(file: File): Promise<LoadedArchive> {
  const zip = await JSZip.loadAsync(file)
  const entries = Object.values(zip.files).filter(
    (entry) => !entry.dir && !isIgnoredArchiveEntry(entry.name),
  )

  const chatEntries = entries.filter((e) => isChatTxtEntry(e.name))
  if (chatEntries.length === 0) {
    throw new Error(
      'No _chat.txt files found inside this zip archive. Expected paths like direct-casts/inbox/@user (fid-fid)/_chat.txt.',
    )
  }

  // Group non-chat files by their directory so we can attach sibling media
  const filesByDir = new Map<string, JSZip.JSZipObject[]>()
  for (const entry of entries) {
    if (isChatTxtEntry(entry.name)) continue
    const norm = entry.name.replace(/\\/g, '/').replace(/^\/+/, '')
    const dir = norm.split('/').slice(0, -1).join('/')
    const list = filesByDir.get(dir) ?? []
    list.push(entry)
    filesByDir.set(dir, list)
  }

  const conversations: Conversation[] = []

  for (let i = 0; i < chatEntries.length; i++) {
    const entry = chatEntries[i]
    const normPath = entry.name.replace(/\\/g, '/').replace(/^\/+/, '')
    const { folderDir } = parseArchivePath(normPath)
    const rawText = await entry.async('string')

    const siblingEntries = filesByDir.get(folderDir) ?? []
    const attachments: ConversationAttachment[] = []
    for (const sibling of siblingEntries) {
      const siblingName = sibling.name.split('/').pop() ?? sibling.name
      const mimeType = guessMimeType(siblingName)
      if (
        mimeType.startsWith('image/') ||
        mimeType.startsWith('video/') ||
        mimeType.startsWith('audio/')
      ) {
        const blob = await sibling.async('blob')
        const typedBlob = new Blob([blob], { type: mimeType })
        attachments.push({
          name: siblingName,
          path: sibling.name,
          mimeType,
          url: URL.createObjectURL(typedBlob),
          size: typedBlob.size,
        })
      }
    }

    conversations.push(buildConversation(`conv-${i}`, normPath, rawText, attachments))
  }

  return finalizeArchive(file.name, 'zip', conversations)
}

/**
 * Parses an unzipped folder selected via <input webkitdirectory> or drag-and-drop.
 */
export async function importFileList(files: File[]): Promise<LoadedArchive> {
  const validFiles = files.filter((f) => {
    const rel = f.webkitRelativePath || f.name
    return !isIgnoredArchiveEntry(rel)
  })

  const chatFiles = validFiles.filter((f) => isChatTxtEntry(f.webkitRelativePath || f.name))
  if (chatFiles.length === 0) {
    throw new Error(
      'No _chat.txt files found in the selected folder. Expected paths like inbox/@user (fid-fid)/_chat.txt.',
    )
  }

  const filesByDir = new Map<string, File[]>()
  for (const f of validFiles) {
    const rel = (f.webkitRelativePath || f.name).replace(/\\/g, '/').replace(/^\/+/, '')
    if (isChatTxtEntry(rel)) continue
    const dir = rel.split('/').slice(0, -1).join('/')
    const list = filesByDir.get(dir) ?? []
    list.push(f)
    filesByDir.set(dir, list)
  }

  const conversations: Conversation[] = []
  for (let i = 0; i < chatFiles.length; i++) {
    const f = chatFiles[i]
    const rel = (f.webkitRelativePath || f.name).replace(/\\/g, '/').replace(/^\/+/, '')
    const { folderDir } = parseArchivePath(rel)
    const rawText = await f.text()

    const siblings = filesByDir.get(folderDir) ?? []
    const attachments: ConversationAttachment[] = []
    for (const sibling of siblings) {
      const mimeType = sibling.type || guessMimeType(sibling.name)
      if (
        mimeType.startsWith('image/') ||
        mimeType.startsWith('video/') ||
        mimeType.startsWith('audio/')
      ) {
        attachments.push({
          name: sibling.name,
          path: sibling.webkitRelativePath || sibling.name,
          mimeType,
          url: URL.createObjectURL(sibling),
          size: sibling.size,
        })
      }
    }

    conversations.push(buildConversation(`conv-${i}`, rel, rawText, attachments))
  }

  const rootName =
    (chatFiles[0].webkitRelativePath || '').split('/')[0] || 'Imported Folder'

  return finalizeArchive(rootName, 'folder', conversations)
}
