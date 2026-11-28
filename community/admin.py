from django.contrib import admin

from .models import Review, ReviewFlag, ReviewVote


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ('id', 'book', 'user', 'stars', 'moderation_status', 'created_at')
    list_filter = ('moderation_status', 'has_spoilers')


admin.site.register(ReviewVote)
admin.site.register(ReviewFlag)
