from django.conf import settings
from django.db import models


class ReadingProgress(models.Model):
    STATUS_CHOICES = [
        ('want', 'Want to Read'),
        ('reading', 'Currently Reading'),
        ('finished', 'Finished'),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='reading_progress',
    )
    book = models.ForeignKey(
        'catalog.Book',
        on_delete=models.CASCADE,
        related_name='reading_progress',
    )
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='want')
    current_page = models.PositiveIntegerField(default=1)
    furthest_page = models.PositiveIntegerField(default=0)
    current_chapter = models.PositiveIntegerField(default=0)
    furthest_chapter = models.PositiveIntegerField(default=0)
    total_pages = models.PositiveIntegerField(default=0)
    location = models.CharField(max_length=2000, blank=True, null=True)
    updated_at = models.DateTimeField(auto_now=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['user', 'book'], name='unique_user_book_progress')
        ]


class ReadingEvent(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='reading_events',
    )
    book = models.ForeignKey(
        'catalog.Book',
        on_delete=models.CASCADE,
        related_name='reading_events',
    )
    pages_read = models.PositiveIntegerField(default=0)
    day = models.DateField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['user', 'book', 'day'], name='unique_user_book_day_event')
        ]


class Bookmark(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='bookmarks',
    )
    book = models.ForeignKey(
        'catalog.Book',
        on_delete=models.CASCADE,
        related_name='bookmarks',
    )
    page = models.PositiveIntegerField(default=1)
    chapter = models.PositiveIntegerField(default=0)
    location = models.CharField(max_length=2000, blank=True, null=True)
    label = models.CharField(max_length=100, default='Bookmark')
    created_at = models.DateTimeField(auto_now_add=True)


class MarginalNote(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='marginal_notes',
    )
    book = models.ForeignKey(
        'catalog.Book',
        on_delete=models.CASCADE,
        related_name='marginal_notes',
    )
    body = models.TextField(max_length=3000)
    page = models.PositiveIntegerField(default=1)
    unlock_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class Highlight(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='highlights',
    )
    document_key = models.CharField(max_length=80)
    content_version = models.CharField(max_length=64)
    page = models.PositiveIntegerField()
    start = models.PositiveIntegerField()
    end = models.PositiveIntegerField()
    quote = models.TextField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)


class JournalEntry(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='journal_entries',
    )
    content = models.TextField(max_length=5000)
    extracted_mood = models.CharField(max_length=100, blank=True, default='')
    recommendation_summary = models.CharField(max_length=2000, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
