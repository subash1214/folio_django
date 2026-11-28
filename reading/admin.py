from django.contrib import admin

from .models import Bookmark, Highlight, JournalEntry, MarginalNote, ReadingEvent, ReadingProgress


@admin.register(ReadingProgress)
class ReadingProgressAdmin(admin.ModelAdmin):
    list_display = ('user', 'book', 'status', 'current_page', 'furthest_page', 'updated_at')


admin.site.register(ReadingEvent)
admin.site.register(Bookmark)
admin.site.register(MarginalNote)
admin.site.register(Highlight)
admin.site.register(JournalEntry)
