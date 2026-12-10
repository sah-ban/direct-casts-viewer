import type { ChatMessage, Conversation, IdentityConfig } from '../types/chat'
import { formatHandle, normalizeHandle } from './parser'

export interface SenderSummary {
  handle: string
  normalized: string
  conversationCount: number
  messageCount: number
}

/**
 * Collects all distinct non-system senders across conversations, sorted by frequency.
 */
export function collectSenders(conversations: Conversation[]): SenderSummary[] {
  const map = new Map<string, SenderSummary>()

  for (const conv of conversations) {
    const seenInConv = new Set<string>()
    for (const msg of conv.messages) {
      if (msg.isSystem || !msg.sender) continue
      const norm = normalizeHandle(msg.sender)
      if (!norm) continue

      let entry = map.get(norm)
      if (!entry) {
        entry = {
          handle: msg.sender,
          normalized: norm,
          conversationCount: 0,
          messageCount: 0,
        }
        map.set(norm, entry)
      }
      entry.messageCount += 1
      if (!seenInConv.has(norm)) {
        seenInConv.add(norm)
        entry.conversationCount += 1
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => b.conversationCount - a.conversationCount || b.messageCount - a.messageCount,
  )
}

/**
 * Infers the archive owner's FID by finding the numeric FID that appears
 * across the highest number of conversation folders (e.g. "268438" in "268438-37").
 */
export function detectOwnerFid(conversations: Conversation[]): string | null {
  const counts = new Map<string, number>()

  for (const conv of conversations) {
    const uniqueFids = new Set(conv.folderFids)
    for (const fid of uniqueFids) {
      counts.set(fid, (counts.get(fid) ?? 0) + 1)
    }
  }

  if (counts.size === 0) return null

  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])
  const [topFid, topCount] = sorted[0]

  // If multiple conversations exist, require topFid to appear in at least 2 or beat runner-up
  if (conversations.length === 1) {
    // In a single 1:1 folder like "@balajis.eth (268438-37)", the first FID is commonly the exporter,
    // though without user input we shouldn't over-claim unless user enters it. Return first FID as hint.
    return conversations[0].folderFids[0] ?? null
  }

  if (sorted.length > 1 && sorted[1][1] === topCount) {
    return null
  }

  return topCount >= 2 ? topFid : null
}

/**
 * Resolves who "Me" is based on user input (FID like "268438" or handle like "@cashlessman.eth")
 * combined with cross-conversation heuristics.
 */
export function resolveIdentity(
  conversations: Conversation[],
  userInput: string,
): IdentityConfig {
  const trimmed = userInput.trim()
  const isNumericInput = /^\d+$/.test(trimmed)
  const detectedFid = detectOwnerFid(conversations)
  const resolvedFid = isNumericInput ? trimmed : detectedFid

  // Case 1: User explicitly entered a handle (e.g. "@cashlessman.eth" or "cashlessman.eth")
  if (trimmed && !isNumericInput) {
    return {
      userInput,
      resolvedFid,
      resolvedHandle: formatHandle(trimmed),
      isManualHandle: true,
    }
  }

  // Case 2: Infer handle from conversations where folder title is the peer (e.g. "@balajis.eth (268438-37)")
  // Any sender in that conversation whose handle != folder title is a candidate for "Me".
  const candidateScores = new Map<string, { handle: string; score: number }>()

  for (const conv of conversations) {
    // If we know resolvedFid and folder lists FIDs, prioritize conversations that include resolvedFid
    if (resolvedFid && conv.folderFids.length > 0 && !conv.folderFids.includes(resolvedFid)) {
      continue
    }

    const peerNorm = normalizeHandle(conv.title)
    // Skip group chats (more than 2 FIDs) for peer-exclusion heuristic
    if (conv.folderFids.length > 2) continue

    const nonPeerSenders = new Set<string>()
    for (const participant of conv.participants) {
      const pNorm = normalizeHandle(participant)
      if (pNorm && pNorm !== peerNorm) {
        nonPeerSenders.add(pNorm)
      }
    }

    for (const norm of nonPeerSenders) {
      const original =
        conv.participants.find((p) => normalizeHandle(p) === norm) ?? norm
      const existing = candidateScores.get(norm)
      if (existing) {
        existing.score += 1
      } else {
        candidateScores.set(norm, { handle: original, score: 1 })
      }
    }
  }

  const ranked = Array.from(candidateScores.values()).sort((a, b) => b.score - a.score)
  const inferredHandle = ranked[0]?.handle ? formatHandle(ranked[0].handle) : null

  return {
    userInput,
    resolvedFid,
    resolvedHandle: inferredHandle,
    isManualHandle: false,
  }
}

/**
 * Determines whether a message was sent by "Me".
 */
export function isMessageFromMe(
  message: ChatMessage,
  conversation: Conversation,
  identity: IdentityConfig,
): boolean {
  if (message.isSystem) return false

  const senderNorm = normalizeHandle(message.sender)
  if (!senderNorm) return false

  if (identity.resolvedHandle) {
    return senderNorm === normalizeHandle(identity.resolvedHandle)
  }

  // Fallback for single 1:1 conversation if no handle resolved yet
  if (conversation.folderFids.length === 2 && conversation.title.startsWith('@')) {
    return senderNorm !== normalizeHandle(conversation.title)
  }

  return false
}

/**
 * Returns the peer FID (the other participant's FID) in a 1:1 conversation if known.
 */
export function getPeerFids(
  conversation: Conversation,
  resolvedFid: string | null,
): string[] {
  if (!resolvedFid) return conversation.folderFids
  return conversation.folderFids.filter((fid) => fid !== resolvedFid)
}
