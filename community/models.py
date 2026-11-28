from django.conf import settings
from django.db import models


class Review(models.Model):
    MODERATION_CHOICES = [
        ('Visible', 'Visible'),
        ('Hidden', 'Hidden'),
        ('Removed', 'Removed'),
    ]

    book = models.ForeignKey(
        'catalog.Book',
        on_delete=models.CASCADE,
        related_name='reviews',
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='reviews',
    )
    stars = models.PositiveSmallIntegerField()
    comment = models.TextField(max_length=5000)
    has_spoilers = models.BooleanField(default=False)
    spoiler_chapter = models.PositiveIntegerField(null=True, blank=True)
    moderation_status = models.CharField(max_length=20, choices=MODERATION_CHOICES, default='Visible')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['user', 'book'], name='unique_user_book_review')
        ]

    def __str__(self):
        return f'Review({self.book_id}, {self.user_id}, {self.stars}*)'


class ReviewVote(models.Model):
    review = models.ForeignKey(Review, on_delete=models.CASCADE, related_name='votes')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='review_votes',
    )
    value = models.SmallIntegerField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['review', 'user'], name='unique_user_review_vote')
        ]


class ReviewFlag(models.Model):
    review = models.ForeignKey(Review, on_delete=models.CASCADE, related_name='flags')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='review_flags',
    )
    reason = models.CharField(max_length=500)
    resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['review', 'user'], name='unique_user_review_flag')
        ]
