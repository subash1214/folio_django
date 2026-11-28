export const genres = ['All books', 'Literary Fiction', 'Fantasy', 'Sci-Fi', 'Mystery', 'Non-Fiction', 'Historical', 'Romance', 'Thriller']

// The offline preview mirrors FolioDbContext's seed data. It is never written to the API.
export const demoBooks = [
  [1, 'Tomorrow, and Tomorrow, and Tomorrow', 'Gabrielle Zevin', 1, 'A friendship story spanning decades', 4.9, 'New', 2500],
  [2, 'The Way of Kings', 'Brandon Sanderson', 2, 'Epic fantasy with intricate world-building', 4.8, '', 2100],
  [3, 'Educated', 'Tara Westover', 5, 'A memoir of a woman who leaves her survivalist family', 4.7, 'Classic', 1800],
  [4, 'Project Hail Mary', 'Andy Weir', 3, 'A thrilling space adventure', 4.9, '', 2200],
  [5, 'The Song of Achilles', 'Madeline Miller', 6, 'A retelling of the Trojan War', 4.6, '', 1600],
  [6, 'The Thursday Murder Club', 'Richard Osman', 4, 'A cozy mystery with heart', 4.5, 'Trending', 2800],
].map(([bookId, title, author, genreType, description, averageRating, badge, reviewCount]) => ({ bookId: `demo-${bookId}`, title, author, genreType, genreName: genres[genreType], description, averageRating, badge, reviewCount, coverStyle: bookId, isActive: true }))

export const sampleBook = {
  bookId: 'folio-sample', title: 'The Library at the End of the Lane', author: 'Folio Originals',
  genreType: 1, genreName: 'Short Story', description: 'A small library, a handwritten map, and an unexpected beginning.',
  badge: 'Read for free', coverStyle: 7, averageRating: 0,
}

// Original short fiction supplied with the app; not an excerpt from a published book.
export const sampleText = `THE LIBRARY AT THE END OF THE LANE
An original short story by Folio

The key arrived on a Tuesday, in an envelope that smelled faintly of rain. There was no letter. Just a brass key, a pressed leaf, and an address written in the careful handwriting of someone who still believed an address could be a kind of invitation.

Mira knew the lane. Everyone in the village knew it, though nobody seemed to agree on where it ended. The baker said it stopped at an orchard. The postman said there was a wall. Her grandmother had always said, “Keep walking.”

So, on the first clear morning of October, she did.

The lane narrowed between two hedges. Wet leaves clung to her shoes. Beyond a bend she found a small building with green windows and a sign that read THE LIBRARY. Someone had painted the letters by hand, leaving the final Y slightly crooked, as if it were leaning toward a better view.

The key fitted. Inside, the air was cool and smelled of paper and cedar. There were seven shelves, two chairs, a kettle, and a table with a book lying open in the middle. On its first page someone had written: Please begin where you are.

Mira sat down. For the first time that week, she did not look at the time.

The book was not a story in the usual sense. It was a collection of small observations, each written in a different hand. A woman had described the sound of her father's bicycle on gravel. A child had drawn a bird with five wings. Someone had copied a recipe for pear cake, then crossed out the sugar and written, “More than you think.”

At the back, there was a map of the village. It showed familiar streets, but the labels were strange. The bridge was called The Place We Forgave Each Other. The empty shop was A Very Good Summer. Beside Mira's own house, in faded blue ink, were the words Not Yet.

She touched the paper. She had lived there for eleven years. She had thought that by now every room, every afternoon, every possible version of her life had become familiar.

“Not yet,” she said aloud. It sounded less like a warning than a promise.

At noon, a man in a red scarf opened the door. He carried a bag of pears and seemed unsurprised to find her there.

“You got a key,” he said.

“Who sent it?”

He put the pears beside the kettle. “Someone who thought you might have something to add.”

Mira looked at the shelves. “Am I supposed to run this place?”

“Only if you like. Mostly we just keep the kettle working.”

They made tea. The man told her about a winter when the river froze, and she told him about the train journey she had taken alone at seventeen. Neither story was particularly remarkable. Both seemed different in the telling, as though the room had made space around them.

Before he left, he put a pencil on the open book.

Mira stayed until the light turned amber on the floor. Then she drew a new line on the map, from her house to the library. Beside it she wrote The Walk I Nearly Didn't Take.

On the next page, she began a story about an envelope. She did not know the ending. For once, this did not seem like a problem.

When she locked the door, she left a pear on the windowsill. The lane was the same lane. The village was the same village. But walking home, she noticed a small gate in the hedge that she had never noticed before.

Tomorrow, she thought.

THE END`
