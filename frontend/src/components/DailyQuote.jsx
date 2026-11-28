import { useEffect, useState } from 'react'
import { dailyQuote } from '../quotes'

export default function DailyQuote() {
  const [quote, setQuote] = useState(() => dailyQuote())
  useEffect(() => {
    const update = () => setQuote(dailyQuote())
    const timer = setInterval(update, 60000)
    window.addEventListener('focus', update)
    return () => { clearInterval(timer); window.removeEventListener('focus', update) }
  }, [])
  return <aside className="daily-quote" aria-label="Daily literary quote"><span className="eyebrow">A LINE TO LIVE WITH · {quote.date}</span><blockquote>“{quote.text}”</blockquote><p>{quote.author} · <a href={quote.source} target="_blank" rel="noreferrer">{quote.work}</a></p><small>A new passage each day at midnight UTC.</small></aside>
}
