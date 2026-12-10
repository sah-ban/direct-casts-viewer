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

  // Case 1: User explicitly entered one or more handles (e.g. "@cashlessman.eth" or "@a, @b")
  if (trimmed && !isNumericInput) {
    const firstHandle = trimmed
      .split(',')
      .map((s) => s.trim())
      .find(Boolean)
    return {
      userInput,
      resolvedFid,
      resolvedHandle: firstHandle ? formatHandle(firstHandle) : null,
      isManualHandle: true,
    }
  }

  // Case 2: Infer handle from 1:1 conversations where folder title is the peer (e.g. "@balajis.eth (268438-37)")
  // Any sender in that conversation whose handle != folder title is a candidate for "Me".
  const candidateScores = new Map<
    string,
    { handle: string; convCount: number; msgCount: number }
  >()

  for (const conv of conversations) {
    // Skip group chats for peer-exclusion heuristic
    if (conv.folderFids.length > 2 || conv.participants.length > 2) continue

    // If we know resolvedFid, only use 1:1 folders that include resolvedFid
    if (resolvedFid && !conv.folderFids.includes(resolvedFid)) {
      continue
    }

    const peerNorm = normalizeHandle(conv.title)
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
      const msgCountInConv = conv.messages.filter(
        (m) => !m.isSystem && normalizeHandle(m.sender) === norm,
      ).length
      const existing = candidateScores.get(norm)
      if (existing) {
        existing.convCount += 1
        existing.msgCount += msgCountInConv
      } else {
        candidateScores.set(norm, {
          handle: original,
          convCount: 1,
          msgCount: msgCountInConv,
        })
      }
    }
  }

  const ranked = Array.from(candidateScores.values()).sort(
    (a, b) => b.convCount - a.convCount || b.msgCount - a.msgCount,
  )
  const inferredHandle = ranked[0]?.handle ? formatHandle(ranked[0].handle) : null

  return {
    userInput,
    resolvedFid,
    resolvedHandle: inferredHandle,
    isManualHandle: false,
  }
}

function getManualHandles(identity: IdentityConfig): string[] {
  if (!identity.isManualHandle) return []
  return identity.userInput
    .split(',')
    .map((s) => normalizeHandle(s))
    .filter(Boolean)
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

  if (identity.isManualHandle) {
    const manualHandles = getManualHandles(identity)
    if (manualHandles.length > 0) {
      return manualHandles.includes(senderNorm)
    }
  }

  if (identity.resolvedHandle) {
    const resolvedNorm = normalizeHandle(identity.resolvedHandle)
    if (senderNorm === resolvedNorm) return true

    // In auto mode, if this is a 1:1 conversation where resolvedHandle doesn't appear
    // (e.g. user changed handle in older chats) and the folder title matches a participant,
    // treat the non-peer participant as "Me".
    const resolvedPresent = conversation.participants.some(
      (p) => normalizeHandle(p) === resolvedNorm,
    )
    if (
      !resolvedPresent &&
      conversation.folderFids.length === 2 &&
      conversation.participants.length <= 2
    ) {
      const peerNorm = normalizeHandle(conversation.title)
      const peerPresent = conversation.participants.some(
        (p) => normalizeHandle(p) === peerNorm,
      )
      if (peerPresent) {
        return senderNorm !== peerNorm
      }
    }

    return false
  }

  // Fallback for 1:1 conversation if no handle resolved yet
  if (conversation.folderFids.length === 2 && conversation.participants.length <= 2) {
    const peerNorm = normalizeHandle(conversation.title)
    if (peerNorm) {
      return senderNorm !== peerNorm
    }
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

function extractUsernameForUrl(candidate: string): string | null {
  const trimmed = candidate.trim()
  if (!trimmed || /\s/.test(trimmed)) return null
  const clean = trimmed.replace(/^@+/, '')
  if (!clean) return null
  return clean
}

/**
 * Returns the Farcaster profile URL (https://farcaster.xyz/<username>) for a 1:1 conversation.
 */
export function getFarcasterProfileUrl(
  conversation: Conversation,
  identity: IdentityConfig,
): string | null {
  if (conversation.folderFids.length > 2 || conversation.participants.length > 2) {
    return null
  }

  const titleHandle = extractUsernameForUrl(conversation.title)
  if (titleHandle) {
    return `https://farcaster.xyz/${encodeURIComponent(titleHandle)}`
  }

  const myNorm = identity.resolvedHandle ? normalizeHandle(identity.resolvedHandle) : null
  for (const participant of conversation.participants) {
    if (myNorm && normalizeHandle(participant) === myNorm) continue
    const handle = extractUsernameForUrl(participant)
    if (handle) {
      return `https://farcaster.xyz/${encodeURIComponent(handle)}`
    }
  }

  return null
}
