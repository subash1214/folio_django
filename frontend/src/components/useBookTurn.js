import { useEffect, useRef, useState } from 'react'

// The same ready / dragging / settling sheet lifecycle as OpenBook, with a
// persistence gate: a gesture is measured first, but paper only moves after save.
export default function useBookTurn({ total, current, onTurn, onCommit }) {
  const [turn, setTurn] = useState(null), [saving, setSaving] = useState(false), [error, setError] = useState('')
  const gesture = useRef(null), locked = useRef(false), alive = useRef(true)
  const frames = useRef([]), timer = useRef(null)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false; frames.current.forEach(cancelAnimationFrame); clearTimeout(timer.current) }
  }, [])
  const instant = () => window.matchMedia('(prefers-reduced-motion: reduce), (max-width: 600px)').matches
  const canTurn = direction => direction === 'next' ? current < total : current > 1
  function finish(target, complete) {
    onCommit(target, complete)
    setTurn(null); locked.current = false
  }
  async function goTo(target, complete = false) {
    if (locked.current || gesture.current || target < 1 || target > total || (target === current && !complete)) return
    locked.current = true; setSaving(true); setError('')
    try {
      const saved = await onTurn(target, complete)
      if (!alive.current) return
      if (saved === false) { setTurn(null); locked.current = false; return }
      if (complete || instant()) { finish(target, complete); return }
      const direction = target > current ? 'next' : 'previous'
      setTurn({ direction, target, progress: 0, phase: 'ready', commit: true })
      // Mount at zero, then paint twice before applying the destination transform.
      frames.current = [requestAnimationFrame(() => {
        frames.current.push(requestAnimationFrame(() => {
          if (instant()) { finish(target, false); return }
          setTurn({ direction, target, progress: 1, phase: 'settling', commit: true })
          timer.current = setTimeout(() => finish(target, false), 620)
        }))
      })]
    } catch (failure) {
      if (alive.current) { setError(failure.message || 'Progress could not be saved. Please try again.'); setTurn(null); locked.current = false }
    } finally { if (alive.current) setSaving(false) }
  }
  function flip(direction) { if (canTurn(direction)) goTo(current + (direction === 'next' ? 1 : -1)) }
  function start(event, direction) {
    if (event.button !== 0 || locked.current || gesture.current || !canTurn(direction)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current = { direction, pointerId: event.pointerId, x: event.clientX, y: event.clientY, width: event.currentTarget.closest('.reader-open-book').getBoundingClientRect().width / 2, progress: 0, distance: 0 }
    setTurn({ direction, target: current + (direction === 'next' ? 1 : -1), progress: 0, phase: 'dragging', commit: false })
  }
  function move(event) {
    const drag = gesture.current
    if (!drag || drag.pointerId !== event.pointerId) return
    drag.distance = Math.hypot(event.clientX - drag.x, event.clientY - drag.y)
    drag.progress = Math.max(0, Math.min(1, (event.clientX - drag.x) * (drag.direction === 'next' ? -1 : 1) / drag.width))
    setTurn(value => ({ ...value, progress: drag.progress }))
  }
  function end(event, cancel = false) {
    const drag = gesture.current
    if (!drag || drag.pointerId !== event.pointerId) return
    gesture.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    setTurn(null)
    if (!cancel && (drag.distance < 8 || drag.progress > .25)) flip(drag.direction)
  }
  return { turn, saving, error, busy: saving || !!turn, goTo, flip, canTurn, start, move, end }
}
