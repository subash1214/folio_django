from django.contrib import admin

from .models import Book, Genre, StoryTag


class StoryTagInline(admin.TabularInline):
    model = StoryTag
    extra = 0


@admin.register(Genre)
class GenreAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'description')


@admin.register(Book)
class BookAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'author', 'genre', 'is_free', 'is_active', 'seed_average_rating')
    list_filter = ('genre', 'is_free', 'is_active')
    search_fields = ('title', 'author', 'isbn')
    inlines = [StoryTagInline]
