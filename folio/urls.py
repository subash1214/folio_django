from pathlib import Path

from django.conf import settings
from django.contrib import admin
from django.http import JsonResponse
from django.shortcuts import render
from django.urls import include, path, re_path
from django.views.static import serve

from administration.views import health_view


def spa_index_view(request, path=''):
    return render(request, 'index.html')


def api_not_found_view(request, path=''):
    return JsonResponse({'message': 'API endpoint not found.'}, status=404)


urlpatterns = [
    path('admin/', admin.site.urls),
    path('health', health_view),
    path('api/', include('accounts.urls')),
    path('api/', include('catalog.urls')),
    path('api/', include('reading.urls')),
    path('api/', include('community.urls')),
    path('api/', include('administration.urls')),
    re_path(r'^api/.*$', api_not_found_view),
    re_path(
        r'^assets/(?P<path>.*)$',
        serve,
        {'document_root': Path(settings.BASE_DIR) / 'static' / 'spa' / 'assets'},
    ),
    re_path(
        r'^(?P<path>favicon\.svg|icons\.svg)$',
        serve,
        {'document_root': Path(settings.BASE_DIR) / 'static' / 'spa'},
    ),
    re_path(r'^(?P<path>.*)$', spa_index_view),
]
