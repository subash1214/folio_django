from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import ReadingPreferences, RefreshSession, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ('email', 'display_name', 'is_staff', 'reading_goal', 'spoiler_shield', 'created_at')
    search_fields = ('email', 'username', 'display_name')
    fieldsets = BaseUserAdmin.fieldsets + (
        (
            'Folio Profile',
            {'fields': ('display_name', 'avatar_path', 'spoiler_shield', 'reading_goal', 'lockout_end')},
        ),
    )


@admin.register(RefreshSession)
class RefreshSessionAdmin(admin.ModelAdmin):
    list_display = ('user', 'expires_at', 'revoked_at', 'created_at')


@admin.register(ReadingPreferences)
class ReadingPreferencesAdmin(admin.ModelAdmin):
    list_display = ('user', 'updated_at')
