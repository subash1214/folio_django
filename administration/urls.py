from django.urls import path

from . import views

urlpatterns = [
    path('status', views.status_view),
    path('admin/overview', views.admin_overview_view),
    path('admin/users', views.admin_users_view),
    path('admin/users/<str:user_id>/roles', views.admin_user_roles_view),
    path('admin/users/<str:user_id>/unlock', views.admin_unlock_user_view),
    path('admin/users/<str:user_id>/revoke-sessions', views.admin_revoke_sessions_view),
    path('admin/audit', views.admin_audit_view),
    path('ai/index-status', views.ai_index_status_view),
    path('ai/reindex', views.ai_reindex_view),
    path('ai/publish-index', views.ai_publish_index_view),
]
