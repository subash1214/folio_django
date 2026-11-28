// Public-domain literary passages; attribution is to the work, not a personal claim by its author.
export const quotes = [
  { text: 'I declare after all there is no enjoyment like reading!', author: 'Jane Austen', work: 'Pride and Prejudice', source: 'https://www.gutenberg.org/ebooks/1342' },
  { text: 'You see, but you do not observe.', author: 'Arthur Conan Doyle', work: 'The Adventures of Sherlock Holmes', source: 'https://www.gutenberg.org/ebooks/1661' },
  { text: 'There is nothing in the world so irresistibly contagious as laughter and good-humour.', author: 'Charles Dickens', work: 'A Christmas Carol', source: 'https://www.gutenberg.org/ebooks/46' },
]

export function dailyQuote(date = new Date()) {
  const day = Math.floor(date.getTime() / 86400000)
  return { ...quotes[((day % quotes.length) + quotes.length) % quotes.length], date: date.toISOString().slice(0, 10) }
}
