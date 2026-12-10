import type { Conversation, LoadedArchive } from '../types/chat'
import { parseArchivePath, parseChatText, parseFolderName } from './parser'

interface SampleSpec {
  path: string
  rawText: string
}

const SAMPLE_CHATS: SampleSpec[] = [
  {
    path: 'direct-casts/inbox/@balajis.eth (268438-37)/_chat.txt',
    rawText: `[2026-12-08, 18:42:10] @cashlessman.eth: Hey Balaji! Wanted to share the local-first message archive viewer we're building.
[2026-12-08, 18:45:03] @balajis.eth: Nice, is everything parsed client-side in the browser?
[2026-12-08, 18:46:21] @cashlessman.eth: Yes — zero backend, zero uploads. You just drop the exported zip and it parses _chat.txt directly in memory.
[2026-12-08, 18:47:55] @balajis.eth: That's the right architecture for private DMs. Open source it so anyone can audit it.
[2026-12-09, 10:15:42] @cashlessman.eth: testTimes are in UTC.`,
  },
  {
    path: 'direct-casts/inbox/@vitalik.eth (268438-5650)/_chat.txt',
    rawText: `[2026-12-07, 14:10:00] @vitalik.eth: Have you checked how UTC timestamps render when switching timezones?
[2026-12-07, 14:12:18] @cashlessman.eth: Yep! Raw exports say "Times are in UTC." so the viewer parses UTC and lets you toggle between Local time and UTC.
[2026-12-07, 14:14:05] @vitalik.eth: Good detail. Multi-line messages should also preserve line breaks cleanly:
- First item
- Second item
[2026-12-07, 14:15:30] @cashlessman.eth: Preserved!
Times are in UTC.`,
  },
  {
    path: 'direct-casts/request/@dwr.eth (268438-3)/_chat.txt',
    rawText: `[2026-12-06, 09:05:11] @dwr.eth: Hey! Thanks for testing the Direct Casts export format.
[2026-12-06, 09:08:44] @dwr.eth: Let us know if any edge cases come up with inbox vs request folders.
Times are in UTC.`,
  },
  {
    path: 'direct-casts/request/@spam-bot-demo (268438-999123)/_chat.txt',
    rawText: `[2026-12-01, 03:20:00] @spam-bot-demo: Claim your airdrop at https://example.com/demo
Times are in UTC.`,
  },
]

/**
 * Creates a sample LoadedArchive matching the Farcaster/Direct Casts export layout
 * so users can explore the UI before importing their own .zip.
 */
export function createSampleArchive(): LoadedArchive {
  const conversations: Conversation[] = SAMPLE_CHATS.map((spec, idx) => {
    const id = `sample-${idx}`
    const { folder, conversationFolderName } = parseArchivePath(spec.path)
    const { title, folderFids, rawIdGroup } = parseFolderName(conversationFolderName)
    const { messages, participants, hasUtcMarker } = parseChatText(spec.rawText, id)
    const lastMessageAt = messages[messages.length - 1]?.timestampMs ?? 0

    return {
      id,
      sourcePath: spec.path,
      folder,
      folderName: conversationFolderName,
      title,
      folderFids,
      rawIdGroup,
      participants,
      messages,
      rawText: spec.rawText,
      attachments: [],
      lastMessageAt,
      hasUtcMarker,
    }
  }).sort((a, b) => b.lastMessageAt - a.lastMessageAt)

  const totalMessages = conversations.reduce((acc, c) => acc + c.messages.length, 0)

  return {
    name: 'sample-direct-casts.zip',
    sourceType: 'sample',
    loadedAt: Date.now(),
    conversations,
    totalMessages,
    folders: ['inbox', 'request'],
  }
}
