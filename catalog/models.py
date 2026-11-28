from datetime import date

from django.db import models
from django.utils import timezone


NARRATIVE_TAGS = [
    "Hero's Journey",
    "Enemies to Lovers",
    "Slow Burn",
    "Non-linear Timeline",
    "Unreliable Narrator",
    "In Media Res",
    "Cliffhanger Heavy",
    "Multiple POVs",
]


class Genre(models.Model):
    name = models.CharField(max_length=50, unique=True)
    description = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['id']

    def __str__(self):
        return self.name


class Book(models.Model):
    title = models.CharField(max_length=200)
    author = models.CharField(max_length=100)
    description = models.TextField(max_length=1000, blank=True, default='')
    genre = models.ForeignKey(Genre, on_delete=models.CASCADE, related_name='books')
    cover_color = models.CharField(max_length=50, default='#244c3d')
    badge = models.CharField(max_length=20, blank=True, null=True)
    is_active = models.BooleanField(default=True)
    published_date = models.DateField(default=date.today)
    created_date = models.DateTimeField(default=timezone.now)
    isbn = models.CharField(max_length=20, blank=True, null=True)
    cover_path = models.CharField(max_length=512, blank=True, null=True)
    file_path = models.CharField(max_length=512, blank=True, null=True)
    file_format = models.CharField(max_length=12, blank=True, null=True)
    license = models.CharField(max_length=100, blank=True, null=True)
    is_free = models.BooleanField(default=False)
    read_time_minutes = models.PositiveIntegerField(default=0)
    chapter_count = models.PositiveIntegerField(default=0)
    seed_average_rating = models.DecimalField(max_digits=4, decimal_places=2, default=0)
    seed_review_count = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['id']

    @property
    def can_read(self):
        return bool(
            self.is_active
            and self.is_free
            and self.file_format == 'txt'
            and self.file_path
            and self.file_path.strip()
            and self.license
            and self.license.strip()
        )

    def __str__(self):
        return f'{self.title} by {self.author}'


class StoryTag(models.Model):
    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name='story_tags')
    name = models.CharField(max_length=60)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['book', 'name'], name='unique_book_story_tag')
        ]

    def __str__(self):
        return f'{self.book_id}: {self.name}'
