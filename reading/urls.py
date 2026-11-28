from django.urls import path

from . import views

urlpatterns = [
    path('me/shelf', views.shelf_list_view),
    path('me/shelf/<int:book_id>', views.shelf_item_view),
    path('me/stats', views.reading_stats_view),
    path('me/bookmarks', views.bookmarks_list_view),
    path('me/bookmarks/<int:item_id>', views.bookmark_detail_view),
    path('me/notes', views.notes_collection_view),
    path('me/notes/<int:note_id>', views.note_delete_view),
    path('me/journals', views.journals_list_view),
    path('me/journals/<int:journal_id>', views.journal_delete_view),
    path('me/highlights', views.highlights_collection_view),
    path('me/highlights/<int:highlight_id>', views.highlight_delete_view),
]
