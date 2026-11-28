from django.urls import path

from . import views

urlpatterns = [
    path('home', views.home_view),
    path('genres', views.genres_list_view),
    path('genres/<int:genre_id>/books', views.genre_books_view),
    path('books', views.books_collection_view),
    path('books/manage', views.books_manage_view),
    path('books/genres', views.books_genres_view),
    path('books/featured', views.books_featured_view),
    path('books/top-ten', views.books_top_ten_view),
    path('books/<int:book_id>', views.book_detail_view),
    path('books/<int:book_id>/read', views.book_read_view),
    path('books/<int:book_id>/cover', views.book_cover_view),
    path('books/<int:book_id>/file', views.book_upload_file_view),
    path('free-books', views.free_books_search_view),
    path('free-books/moods', views.free_books_moods_view),
    path('free-books/<int:book_id>', views.free_book_detail_view),
    path('free-books/<int:book_id>/read', views.free_book_read_view),
    path('dictionary/<str:word>', views.dictionary_view),
]
