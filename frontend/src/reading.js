export function selectionOffsets(range, root, pageText) {
  if (!range || !root || range.collapsed) return null
  function point(node, offset) {
    const element = node.nodeType === 1 ? node : node.parentElement
    const paragraph = element?.closest('[data-text-start]')
    if (!paragraph || !root.contains(paragraph)) return null
    const before = document.createRange()
    before.selectNodeContents(paragraph)
    before.setEnd(node, offset)
    return Number(paragraph.dataset.textStart) + before.toString().length
  }
  const start = point(range.startContainer, range.startOffset), end = point(range.endContainer, range.endOffset)
  if (start === null || end === null || end <= start || end - start > 2000) return null
  const quote = pageText.slice(start, end)
  return quote.trim() ? { start, end, quote } : null
}

export function highlightSegments(text, start, highlights) {
  const end = start + text.length
  const ranges = highlights.filter(h => h.end > start && h.start < end)
  const points = [...new Set([start, end, ...ranges.flatMap(h => [Math.max(start, h.start), Math.min(end, h.end)])])].sort((a, b) => a - b)
  return points.slice(0, -1).map((point, index) => ({ text: text.slice(point - start, points[index + 1] - start), highlighted: ranges.some(h => h.start <= point && h.end > point), start: point }))
}

export async function contentVersion(text) {
  const bytes = new TextEncoder().encode('folio-reader-v1\n' + text)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(hash)].map(value => value.toString(16).padStart(2, '0')).join('')
}

export function dictionaryWord(selection) { return selection.trim().replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '') }
