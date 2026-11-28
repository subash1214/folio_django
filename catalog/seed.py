from datetime import date

from django.db import connection

from .models import Book, Genre, StoryTag

INITIAL_GENRES = [
    (1, 'Literary Fiction', 'Serious literary works'),
    (2, 'Fantasy', 'Fantasy and magical worlds'),
    (3, 'Sci-Fi', 'Science fiction'),
    (4, 'Mystery', 'Mystery and detective fiction'),
    (5, 'Non-Fiction', 'Non-fiction works'),
    (6, 'Historical', 'Historical fiction'),
    (7, 'Romance', 'Romance'),
    (8, 'Thriller', 'Thrillers'),
    (9, 'Unclassified', 'Genre has not been established from the source.'),
]

INITIAL_BOOKS = [
    {
        'title': 'Tomorrow, and Tomorrow, and Tomorrow',
        'author': 'Gabrielle Zevin',
        'description': 'A friendship story spanning decades',
        'genre_id': 1,
        'cover_color': 'linear-gradient(155deg,#1a3a5c,#0d1f33)',
        'badge': 'New',
        'published_date': date(2023, 11, 1),
        'seed_average_rating': 4.9,
        'seed_review_count': 2500,
        'read_time_minutes': 360,
        'tags': ['Non-linear Timeline', 'Multiple POVs'],
    },
    {
        'title': 'The Way of Kings',
        'author': 'Brandon Sanderson',
        'description': 'Epic fantasy with intricate world-building',
        'genre_id': 2,
        'cover_color': 'linear-gradient(155deg,#4a1520,#2a0a10)',
        'badge': None,
        'published_date': date(2010, 8, 31),
        'seed_average_rating': 4.8,
        'seed_review_count': 2100,
        'read_time_minutes': 360,
        'tags': ["Hero's Journey", 'Multiple POVs', 'Cliffhanger Heavy'],
    },
    {
        'title': 'Educated',
        'author': 'Tara Westover',
        'description': 'A memoir of a woman who leaves her survivalist family',
        'genre_id': 5,
        'cover_color': 'linear-gradient(155deg,#2d4a1a,#1a2d0e)',
        'badge': 'Classic',
        'published_date': date(2018, 2, 20),
        'seed_average_rating': 4.7,
        'seed_review_count': 1800,
        'read_time_minutes': 360,
        'tags': ["Hero's Journey"],
    },
    {
        'title': 'Project Hail Mary',
        'author': 'Andy Weir',
        'description': 'A thrilling space adventure',
        'genre_id': 3,
        'cover_color': 'linear-gradient(155deg,#3a2a5c,#1e1530)',
        'badge': None,
        'published_date': date(2021, 5, 4),
        'seed_average_rating': 4.9,
        'seed_review_count': 2200,
        'read_time_minutes': 360,
        'tags': ['Non-linear Timeline', 'In Media Res'],
    },
    {
        'title': 'The Song of Achilles',
        'author': 'Madeline Miller',
        'description': 'A retelling of the Trojan War',
        'genre_id': 6,
        'cover_color': 'linear-gradient(155deg,#5a3a1a,#321e08)',
        'badge': None,
        'published_date': date(2011, 9, 27),
        'seed_average_rating': 4.6,
        'seed_review_count': 1600,
        'read_time_minutes': 360,
        'tags': ['Slow Burn'],
    },
    {
        'title': 'The Thursday Murder Club',
        'author': 'Richard Osman',
        'description': 'A cozy mystery with heart',
        'genre_id': 4,
        'cover_color': 'linear-gradient(155deg,#1a3d3d,#0d2020)',
        'badge': 'Trending',
        'published_date': date(2020, 9, 3),
        'seed_average_rating': 4.5,
        'seed_review_count': 2800,
        'read_time_minutes': 360,
        'tags': ['Multiple POVs'],
    },
    {
        'title': 'The Library at the End of the Lane',
        'author': 'BookNerd Originals',
        'description': (
            'A small library, a handwritten map, and an unexpected beginning. '
            'A complete original short story about curiosity and finding your way.'
        ),
        'genre_id': 1,
        'cover_color': '#66745b',
        'badge': 'Read for free',
        'published_date': date(2026, 9, 18),
        'is_free': True,
        'file_path': 'bundled/library-at-the-end.txt',
        'file_format': 'txt',
        'license': 'CC0-1.0 - original BookNerd sample',
        'read_time_minutes': 8,
        'chapter_count': 3,
        'seed_average_rating': 4.8,
        'seed_review_count': 120,
        'tags': ['Slow Burn'],
    },
]


def seed_catalog():
    genres_added = 0
    for genre_id, name, description in INITIAL_GENRES:
        _, created = Genre.objects.get_or_create(
            id=genre_id,
            defaults={'name': name, 'description': description},
        )
        if created:
            genres_added += 1

    books_added = 0
    for entry in INITIAL_BOOKS:
        tags = entry.get('tags', [])
        defaults = {k: v for k, v in entry.items() if k not in ('title', 'author', 'tags')}
        book, created = Book.objects.get_or_create(
            title=entry['title'],
            author=entry['author'],
            defaults=defaults,
        )
        if created:
            books_added += 1
        for tag in tags:
            StoryTag.objects.get_or_create(book=book, name=tag)

    if connection.vendor == 'postgresql':
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT setval(pg_get_serial_sequence('catalog_genre', 'id'), "
                "COALESCE((SELECT MAX(id) FROM catalog_genre), 1));"
            )

    return genres_added, books_added
