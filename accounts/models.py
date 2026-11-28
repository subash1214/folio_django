import uuid

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    email = models.EmailField(unique=True)
    display_name = models.CharField(max_length=80, default='Reader')
    avatar_path = models.CharField(max_length=512, blank=True, null=True)
    spoiler_shield = models.BooleanField(default=True)
    reading_goal = models.PositiveIntegerField(default=12)
    security_stamp = models.UUIDField(default=uuid.uuid4)
    failed_login_count = models.PositiveIntegerField(default=0)
    lockout_end = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def roles_list(self):
        return ['User', 'Admin'] if self.is_staff else ['User']

    def __str__(self):
        return self.email or self.username


class RefreshSession(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    family_id = models.UUIDField(default=uuid.uuid4)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='refresh_sessions',
    )
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f'RefreshSession({self.user_id})'


class ReadingPreferences(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='preferences',
    )
    genre_ids = models.JSONField(default=list)
    authors = models.JSONField(default=list)
    book_ids = models.JSONField(default=list)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'Preferences({self.user_id})'
