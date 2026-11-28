import { describe, it, mock } from 'node:test'
import assert from 'node:assert/strict'
import { contentVersion, dictionaryWord, highlightSegments } from './reading.js'
import { dailyQuote } from './quotes.js'
import { demoBooks, sampleText } from './data.js'
import { detectiveMatches, fetchCatalog, noteVisibility, paginateText } from './lib.js'
import { api, setAccessToken, setSessionListener } from './services/api.js'
import { previewCatalog } from './preview.js'
import { bookWorkKey, uniqueBookEditions } from './bookEditions.js'

describe('Duplicate book editions', () => {
  it('groups title/author variants and prefers the edition with reading content', () => {
    const unavailable = { id: 1, title: 'Romeo and Juliet', author: 'Shakespeare, William', canRead: false }
    const readable = { id: 2, title: 'ROMEO & JULIET', author: 'William Shakespeare', canRead: true }
    assert.equal(bookWorkKey(unavailable), bookWorkKey(readable))
    assert.deepEqual(uniqueBookEditions([unavailable, readable, { ...readable, id: 3 }]), [readable])
  })
  it('deduplicates accumulated pages without merging different authors or volumes', () => {
    const first = { id: 1, title: 'Collected Stories — Volume 1', author: 'Writer One', canRead: true }
    const next = [{ ...first, id: 2 }, { ...first, id: 3, title: 'Collected Stories — Volume 2' }, { ...first, id: 4, author: 'Writer Two' }]
    assert.deepEqual(uniqueBookEditions([first, ...next]).map(book => book.id), [1, 3, 4])
  })
})

describe('Readable Discover preview', () => {
  it('only returns the readable sample, including after filtering and pagination', () => {
    const catalog = previewCatalog({ readableOnly: true, pageSize: 1 })
    assert.equal(catalog.totalItems, 1)
    assert.equal(catalog.totalPages, 1)
    assert.equal(catalog.items[0].bookId, 'sample')
    assert.equal(catalog.items[0].canRead, true)
    assert.equal(previewCatalog({ readableOnly: true, search: 'Andy Weir' }).totalItems, 0)
    assert.equal(previewCatalog({ readableOnly: true, genres: [2] }).totalItems, 0)
  })
})

describe('Account session recovery', () => {
  it('refreshes an expired token before retrying a profile save', async (t) => {
    const requests = []
    let sessionUser = null
    setAccessToken('expired-token')
    setSessionListener(user => { sessionUser = user })
    t.after(() => { mock.restoreAll(); setAccessToken(null); setSessionListener(() => {}) })
    mock.method(globalThis, 'fetch', async (url, options) => {
      requests.push({ url, ...options })
      if (url === '/api/auth/refresh') return Response.json({ accessToken: 'renewed-token', user: { id: 'reader' } })
      if (options.headers.Authorization === 'Bearer expired-token') return new Response(null, { status: 401 })
      return Response.json({ id: 'reader', displayName: 'Updated reader' })
    })
    const profile = await api('/auth/profile', { method: 'PUT', body: { displayName: 'Updated reader' } })
    assert.equal(profile.displayName, 'Updated reader')
    assert.equal(sessionUser.id, 'reader')
    assert.deepEqual(requests.map(request => request.url), ['/api/auth/profile', '/api/auth/refresh', '/api/auth/profile'])
    assert.equal(requests[2].headers.Authorization, 'Bearer renewed-token')
    assert.equal(requests[2].method, 'PUT')
    assert.equal(requests[2].body, requests[0].body)
  })

  it('does not refresh after an incorrect login password', async (t) => {
    const requests = []
    t.after(() => mock.restoreAll())
    mock.method(globalThis, 'fetch', async url => {
      requests.push(url)
      return Response.json({ message: 'Incorrect password.' }, { status: 401 })
    })
    await assert.rejects(api('/auth/login', { method: 'POST', body: { email: 'reader@example.com', password: 'incorrect' } }), { message: 'Incorrect password.', status: 401 })
    assert.deepEqual(requests, ['/api/auth/login'])
  })

  it('stops retrying when a renewed session is also rejected', async (t) => {
    const requests = []
    t.after(() => { mock.restoreAll(); setAccessToken(null) })
    mock.method(globalThis, 'fetch', async url => {
      requests.push(url)
      if (url === '/api/auth/refresh') return Response.json({ accessToken: 'renewed-token', user: { id: 'reader' } })
      return new Response(null, { status: 401 })
    })
    await assert.rejects(api('/auth/me'), { status: 401 })
    assert.deepEqual(requests, ['/api/auth/me', '/api/auth/refresh', '/api/auth/me'])
  })
})

describe('Reader annotations and daily quotes', () => {
  it('preserves text when highlights overlap and cross paragraph boundaries', () => {
    const segments = highlightSegments('abcdef', 10, [{ start: 8, end: 12 }, { start: 11, end: 14 }, { start: 15, end: 20 }])
    assert.equal(segments.map(s => s.text).join(''), 'abcdef')
    assert.equal(segments.filter(s => s.highlighted).map(s => s.text).join(''), 'abcdf')
    assert.deepEqual(highlightSegments('abc', 0, []), [{ text: 'abc', highlighted: false, start: 0 }])
  })
  it('ties saved highlights to the exact edition of a document', async () => {
    const first = await contentVersion('The same text')
    assert.match(first, /^[a-f0-9]{64}$/)
    assert.equal(first, await contentVersion('The same text'))
    assert.notEqual(first, await contentVersion('The changed text'))
    assert.equal(dictionaryWord('“wonder,”'), 'wonder')
    assert.equal(dictionaryWord("don't"), "don't")
  })
  it('keeps a quote stable during a UTC day and changes it at midnight', () => {
    const first = dailyQuote(new Date('2026-09-20T00:00:00Z'))
    assert.deepEqual(first, dailyQuote(new Date('2026-09-20T23:59:59Z')))
    assert.notEqual(first.text, dailyQuote(new Date('2026-09-21T00:00:00Z')).text)
    assert.ok(first.source.startsWith('https://www.gutenberg.org/ebooks/'))
  })
})

describe('Book Detective', () => {
  it('finds a book using description clues without showing unrelated books', () => {
    const matches = detectiveMatches(demoBooks, 'I remember a space adventure')
    assert.equal(matches.length, 1)
    assert.equal(matches[0].book.title, 'Project Hail Mary')
    assert.deepEqual(matches[0].matches, ['space', 'adventure'])
  })
  it('respects the genre and handles meaningless clues', () => {
    assert.deepEqual(detectiveMatches(demoBooks, 'space adventure', 'Mystery'), [])
    assert.deepEqual(detectiveMatches(demoBooks, 'a story I remember'), [])
    assert.equal(detectiveMatches(demoBooks, '', 'Mystery')[0].book.title, 'The Thursday Murder Club')
  })
})
describe('Spoiler Shield and time capsules', () => {
  const now = Date.parse('2026-09-18T12:00:00Z')
  it('keeps account locks authoritative until a server refresh releases them', () => {
    const note = { page: 1, unlockAt: '2026-09-17T12:00:00Z', state: 'sealed', body: null }
    assert.equal(noteVisibility(note, 10, false, now), 'sealed')
    assert.equal(noteVisibility({ ...note, state: 'spoiler' }, 10, false, now), 'spoiler')
    assert.equal(noteVisibility({ ...note, state: 'open' }, 0, true, now), 'open')
  })
  it('does not reveal future capsules even when the shield is off', () => {
    assert.equal(noteVisibility({ page: 1, unlockAt: '2026-09-19T12:00:00Z' }, 10, false, now), 'sealed')
  })
  it('requires both the capsule date and reading progress when the shield is on', () => {
    const note = { page: 10, unlockAt: '2026-09-18T12:00:00Z' }
    assert.equal(noteVisibility(note, 9, true, now), 'spoiler')
    assert.equal(noteVisibility(note, 10, true, now), 'open')
    assert.equal(noteVisibility(note, 0, false, now), 'open')
    assert.equal(noteVisibility({ page: 1 }, 0, true, now), 'spoiler')
  })
})
describe('Reading room', () => {
  it('preserves every word across page boundaries and handles CRLF text', () => {
    const pages = paginateText(sampleText.replace(/\n/g, '\r\n'))
    assert.ok(pages.length > 1)
    assert.equal(pages.join(' ').replace(/\s+/g, ' ').trim(), sampleText.replace(/\s+/g, ' ').trim())
    assert.ok(pages.every(page => page.length < 1850))
    assert.deepEqual(paginateText('   '), [])
  })
})
describe('API catalog', () => {
  it('loads every server page and normalizes the existing DTO', async () => {
    const requests = []
    const fetch = mock.method(globalThis, 'fetch', async url => {
      requests.push(url)
      return { ok: true, json: async () => ({ totalPages: 2, items: [{ bookId: requests.length, title: 'Test', genreType: 3, averageRating: '4.5' }] }) }
    })
    try {
      const books = await fetchCatalog(new AbortController().signal)
      assert.equal(books.length, 2)
      assert.match(requests[1], /page=2&/)
      assert.equal(books[0].genreName, 'Sci-Fi')
      assert.equal(books[0].averageRating, 4.5)
    } finally { fetch.mock.restore() }
  })
  it('rejects malformed API data so the UI can show preview mode', async () => {
    const fetch = mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({}) }))
    try { await assert.rejects(fetchCatalog(new AbortController().signal), /unexpected response/) } finally { fetch.mock.restore() }
  })
})
