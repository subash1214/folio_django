from datetime import timedelta

from django.db.models import Avg, Count
from django.utils import timezone

from community.models import Review
from reading.models import ReadingEvent


def serialize_genre(genre):
    return {
        'genreId': genre.id,
        'name': genre.name,
        'description': genre.description,
    }


def serialize_books(books):
    book_list = list(books)
    if not book_list:
        return []

    book_ids = [b.id for b in book_list]
    week_ago = timezone.now().date() - timedelta(days=7)
    month_ago = timezone.now() - timedelta(days=30)

    review_stats = {
        row['book_id']: (float(row['avg_stars'] or 0), row['total'])
        for row in Review.objects.filter(book_id__in=book_ids, moderation_status='Visible')
        .values('book_id')
        .annotate(avg_stars=Avg('stars'), total=Count('id'))
    }
    trending_ids = set(
        ReadingEvent.objects.filter(book_id__in=book_ids, day__gte=week_ago)
        .values_list('book_id', flat=True)
        .distinct()
    )

    result = []
    for book in book_list:
        avg_rating, rev_count = review_stats.get(
            book.id, (float(book.seed_average_rating or 0), 0)
        )
        tags = [tag.name for tag in book.story_tags.all()]
        result.append(
            {
                'bookId': book.id,
                'title': book.title,
                'author': book.author,
                'description': book.description,
                'genreId': book.genre_id,
                'genreName': book.genre.name if book.genre_id else 'Other',
                'genreType': book.genre_id,
                'coverColor': book.cover_color,
                'badge': book.badge,
                'averageRating': round(avg_rating, 2),
                'reviewCount': rev_count,
                'isNew': book.created_date > month_ago,
                'isTrending': book.id in trending_ids,
                'publishedDate': book.published_date.isoformat(),
                'isActive': book.is_active,
                'createdDate': book.created_date.isoformat(),
                'isbn': book.isbn,
                'coverUrl': f'/api/books/{book.id}/cover' if book.cover_path else None,
                'isFree': book.is_free,
                'fileFormat': book.file_format,
                'license': book.license,
                'canRead': book.can_read,
                'readTimeMinutes': book.read_time_minutes,
                'chapterCount': book.chapter_count,
                'storyStructureTags': tags,
            }
        )
    return result


def serialize_book(book):
    return serialize_books([book])[0]
