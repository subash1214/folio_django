from django.urls import path

from . import views

urlpatterns = [
    path('auth/register', views.register_view),
    path('auth/login', views.login_view),
    path('auth/refresh', views.refresh_view),
    path('auth/logout', views.logout_view),
    path('auth/me', views.me_view),
    path('auth/profile', views.profile_view),
    path('auth/forgot-password', views.forgot_password_view),
    path('auth/reset-password', views.reset_password_view),
    path('auth/admin-register', views.admin_register_view),
    path('profiles/avatar', views.upload_avatar_view),
    path('profiles/<str:user_id>/avatar', views.avatar_view),
    path('me/preferences', views.preferences_view),
    path('me/preferences/options', views.preferences_options_view),
]
