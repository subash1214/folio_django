from django.urls import path

from . import views

urlpatterns = [
    path('books/<int:book_id>/reviews', views.book_reviews_view),
    path('reviews/<int:review_id>', views.review_delete_view),
    path('reviews/<int:review_id>/vote', views.review_vote_view),
    path('reviews/<int:review_id>/flag', views.review_flag_view),
    path('admin/reviews', views.admin_reviews_queue_view),
    path('admin/reviews/<int:review_id>', views.admin_moderate_review_view),
    path('recommendations/tags', views.recommendation_tags_view),
    path('recommendations/structure', views.recommendation_structure_view),
    path('recommendations/trending', views.recommendation_trending_view),
    path('recommendations/for-you', views.recommendation_for_you_view),
    path('ai/detective', views.ai_detective_view),
    path('ai/mood-recommend', views.ai_mood_recommend_view),
    path('ai/feedback', views.ai_feedback_view),
]
