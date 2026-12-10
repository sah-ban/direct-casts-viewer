import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import {
  parseArchivePath,
  parseChatText,
  parseFolderName,
} from '../parser'
import { getFarcasterProfileUrl, isMessageFromMe, resolveIdentity } from '../identity'
import { importZipFile } from '../archive'
import type { Conversation } from '../../types/chat'

describe('parseArchivePath', () => {
  it('parses /direct-casts/inbox/@balajis.eth (268438-37)/_chat.txt', () => {
    const res = parseArchivePath('/direct-casts/inbox/@balajis.eth (268438-37)/_chat.txt')
    expect(res.folder).toBe('inbox')
    expect(res.conversationFolderName).toBe('@balajis.eth (268438-37)')
  })

  it('normalizes requests folder to request', () => {
    const res = parseArchivePath('direct-casts/requests/@dwr.eth (268438-3)/_chat.txt')
    expect(res.folder).toBe('request')
    expect(res.conversationFolderName).toBe('@dwr.eth (268438-3)')
  })
})

describe('parseFolderName', () => {
  it('extracts title and numeric FIDs', () => {
    const res = parseFolderName('@balajis.eth (268438-37)')
    expect(res.title).toBe('@balajis.eth')
    expect(res.folderFids).toEqual(['268438', '37'])
  })

  it('handles folder names without parentheses', () => {
    const res = parseFolderName('General Chat')
    expect(res.title).toBe('General Chat')
    expect(res.folderFids).toEqual([])
  })
})

describe('parseChatText', () => {
  it('strips concatenated trailing "Times are in UTC." marker', () => {
    const raw = '[2026-12-09, 10:15:42] @cashlessman.eth: testTimes are in UTC.'
    const res = parseChatText(raw)
    expect(res.hasUtcMarker).toBe(true)
    expect(res.messages).toHaveLength(1)
    expect(res.messages[0].sender).toBe('@cashlessman.eth')
    expect(res.messages[0].text).toBe('test')
    expect(res.messages[0].timestampMs).toBe(Date.UTC(2026, 11, 9, 10, 15, 42))
  })

  it('parses multiline messages, URLs, and standalone UTC marker lines', () => {
    const raw = `[2026-12-09, 10:15:42] @cashlessman.eth: Check https://farcaster.xyz
line two
[2026-12-09, 10:16:00] @balajis.eth: Looks good!
Times are in UTC.`

    const res = parseChatText(raw)
    expect(res.hasUtcMarker).toBe(true)
    expect(res.messages).toHaveLength(2)
    expect(res.messages[0].text).toBe('Check https://farcaster.xyz\nline two')
    expect(res.messages[1].sender).toBe('@balajis.eth')
    expect(res.messages[1].text).toBe('Looks good!')
    expect(res.participants).toEqual(['@cashlessman.eth', '@balajis.eth'])
  })
})

describe('resolveIdentity & isMessageFromMe', () => {
  const makeConv = (
    id: string,
    title: string,
    fids: string[],
    senders: string[],
  ): Conversation => ({
    id,
    sourcePath: `direct-casts/inbox/${title} (${fids.join('-')})/_chat.txt`,
    folder: 'inbox',
    folderName: `${title} (${fids.join('-')})`,
    title,
    folderFids: fids,
    participants: senders,
    messages: senders.map((sender, idx) => ({
      id: `${id}-${idx}`,
      timestampMs: Date.UTC(2026, 11, 9, 10, idx, 0),
      rawDate: '2026-12-09',
      rawTime: `10:0${idx}:00`,
      sender,
      text: 'hello',
    })),
    rawText: '',
    attachments: [],
    lastMessageAt: Date.UTC(2026, 11, 9, 10, 0, 0),
    hasUtcMarker: true,
  })

  it('infers @cashlessman.eth from FID 268438 and peer exclusion', () => {
    const convs = [
      makeConv('1', '@balajis.eth', ['268438', '37'], ['@cashlessman.eth', '@balajis.eth']),
      makeConv('2', '@vitalik.eth', ['268438', '5650'], ['@cashlessman.eth', '@vitalik.eth']),
    ]

    const identity = resolveIdentity(convs, '268438')
    expect(identity.resolvedFid).toBe('268438')
    expect(identity.resolvedHandle).toBe('@cashlessman.eth')
    expect(isMessageFromMe(convs[0].messages[0], convs[0], identity)).toBe(true)
    expect(isMessageFromMe(convs[0].messages[1], convs[0], identity)).toBe(false)
  })

  it('auto-detects owner FID across multiple conversations when userInput is empty', () => {
    const convs = [
      makeConv('1', '@balajis.eth', ['268438', '37'], ['@cashlessman.eth', '@balajis.eth']),
      makeConv('2', '@vitalik.eth', ['268438', '5650'], ['@vitalik.eth']),
    ]

    const identity = resolveIdentity(convs, '')
    expect(identity.resolvedFid).toBe('268438')
    expect(identity.resolvedHandle).toBe('@cashlessman.eth')
  })

  it('ignores group chats during 1:1 handle detection and handles renamed accounts', () => {
    const groupConv = makeConv('g1', 'Founders Group', ['268438', '10', '20'], [
      '@alice',
      '@bob',
      '@cashlessman.eth',
    ])
    const dm1 = makeConv('1', '@balajis.eth', ['268438', '37'], ['@cashlessman.eth', '@balajis.eth'])
    const dm2 = makeConv('2', '@dwr.eth', ['268438', '3'], ['@oldcashless', '@dwr.eth'])

    const identity = resolveIdentity([groupConv, dm1, dm2], '268438')
    expect(identity.resolvedHandle).toBe('@cashlessman.eth')
    // Older 1:1 chat with renamed handle still recognizes non-peer sender as Me
    expect(isMessageFromMe(dm2.messages[0], dm2, identity)).toBe(true)
    expect(isMessageFromMe(dm2.messages[1], dm2, identity)).toBe(false)
  })

  it('supports comma-separated manual handles', () => {
    const conv = makeConv('1', '@balajis.eth', ['268438', '37'], ['@oldhandle', '@balajis.eth'])
    const identity = resolveIdentity([conv], '@cashlessman.eth, @oldhandle')
    expect(isMessageFromMe(conv.messages[0], conv, identity)).toBe(true)
    expect(isMessageFromMe(conv.messages[1], conv, identity)).toBe(false)
  })

  it('builds Farcaster profile URLs for 1:1 conversations and skips groups', () => {
    const dm = makeConv('1', '@balajis.eth', ['268438', '37'], ['@cashlessman.eth', '@balajis.eth'])
    const group = makeConv('g1', 'Founders Group', ['268438', '10', '20'], [
      '@alice',
      '@bob',
      '@cashlessman.eth',
    ])
    const identity = resolveIdentity([dm], '268438')

    expect(getFarcasterProfileUrl(dm, identity)).toBe('https://farcaster.xyz/balajis.eth')
    expect(getFarcasterProfileUrl(group, identity)).toBeNull()
  })
})

describe('importZipFile', () => {
  it('unzips and parses inbox and request conversations', async () => {
    const zip = new JSZip()
    zip.file(
      'direct-casts/inbox/@balajis.eth (268438-37)/_chat.txt',
      '[2026-12-09, 10:15:42] @cashlessman.eth: testTimes are in UTC.',
    )
    zip.file(
      'direct-casts/request/@dwr.eth (268438-3)/_chat.txt',
      '[2026-12-08, 09:00:00] @dwr.eth: hello\nTimes are in UTC.',
    )

    const blob = await zip.generateAsync({ type: 'blob' })
    const file = new File([blob], 'export.zip', { type: 'application/zip' })

    const archive = await importZipFile(file)
    expect(archive.conversations).toHaveLength(2)
    expect(archive.folders).toEqual(['inbox', 'request'])
    expect(archive.totalMessages).toBe(2)
    expect(archive.conversations[0].title).toBe('@balajis.eth')
    expect(archive.conversations[0].messages[0].text).toBe('test')
  })
})
