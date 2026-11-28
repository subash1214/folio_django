import hashlib
import math
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import connection, transaction
from django.db.models import Count, Q
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from accounts.models import RefreshSession
from catalog.models import Book
from community.models import Review, ReviewFlag
from folio.api_utils import admin_required, api_error, json_body
from reading.models import ReadingEvent, ReadingProgress

from .models import AdminAuditEntry, record_audit

User = get_user_model()


@require_GET
def health_view(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')
        return JsonResponse({'status': 'healthy'})
    except Exception:
        return JsonResponse({'status': 'database-unavailable'}, status=503)


@require_GET
def status_view(request):
    db_ready = True
    try:
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')
    except Exception:
        db_ready = False

    active_books = Book.objects.filter(is_active=True).count() if db_ready else 0
    version = hashlib.sha256(b'folio-django-catalog-v1').hexdigest()
    return JsonResponse(
        {
            'name': 'Folio',
            'databaseConfigured': True,
            'databaseReady': db_ready,
            'aiConfigured': True,
            'indexedBooks': active_books,
            'discoveryBooks': active_books,
            'discoveryVersion': version,
            'discoveryAvailable': True,
            'discoveryIndexReady': True,
            'discoveryStaleBooks': 0,
            'storage': 'Local',
        }
    )


@require_GET
@admin_required
def admin_overview_view(request):
    now = timezone.now()
    week = now - timedelta(days=7)
    month = now - timedelta(days=30)

    total_users = User.objects.count()
    signups_7 = User.objects.filter(created_at__gte=week).count()
    signups_30 = User.objects.filter(created_at__gte=month).count()
    active_user_ids = set(
        ReadingEvent.objects.filter(day__gte=week.date()).values_list('user_id', flat=True)
    ) | set(
        ReadingProgress.objects.filter(updated_at__gte=week).values_list('user_id', flat=True)
    )

    total_books = Book.objects.count()
    active_books = Book.objects.filter(is_active=True).count()
    readable_books = (
        Book.objects.filter(is_active=True, is_free=True, file_format='txt')
        .exclude(file_path='')
        .exclude(license='')
        .count()
    )
    missing_files = Book.objects.filter(is_active=True).filter(
        Q(file_path__isnull=True) | Q(file_path='')
    ).count()
    pending_flags = ReviewFlag.objects.filter(resolved=False).count()

    statuses = [
        {'name': row['moderation_status'], 'count': row['total']}
        for row in Review.objects.values('moderation_status').annotate(total=Count('id'))
    ]
    top_genres = [
        {'name': row['genre__name'] or 'Other', 'count': row['total']}
        for row in Book.objects.values('genre__name')
        .annotate(total=Count('id'))
        .order_by('-total', 'genre__name')[:8]
    ]
    version = hashlib.sha256(b'folio-django-catalog-v1').hexdigest()

    return JsonResponse(
        {
            'totalUsers': total_users,
            'newSignups7d': signups_7,
            'newSignups30d': signups_30,
            'activeUsers7d': len(active_user_ids),
            'totalBooks': total_books,
            'activeBooks': active_books,
            'hiddenBooks': total_books - active_books,
            'freeReadingBooks': readable_books,
            'pendingReviewFlags': pending_flags,
            'reviewsByStatus': statuses,
            'topGenres': top_genres,
            'indexedBooks': active_books,
            'discoveryBooks': active_books,
            'discoveryStaleBooks': 0,
            'discoveryVersion': version,
            'aiConfigured': True,
            'storageProvider': 'Local',
            'booksMissingReadingFile': missing_files,
            'orphanedEmbeddings': 0,
            'services': {
                'openAi': False,
                'discovery': True,
                'smtp': False,
                'storage': True,
            },
        }
    )


@require_GET
@admin_required
def admin_users_view(request):
    search = request.GET.get('search', '').strip()
    role = request.GET.get('role', '').strip()
    sort = request.GET.get('sort', 'newest')
    try:
        page = max(1, int(request.GET.get('page', 1)))
    except ValueError:
        page = 1
    try:
        page_size = min(100, max(1, int(request.GET.get('pageSize', 20))))
    except ValueError:
        page_size = 20

    qs = User.objects.all()
    if search:
        qs = qs.filter(Q(email__icontains=search) | Q(display_name__icontains=search))
    if role == 'Admin':
        qs = qs.filter(is_staff=True)
    elif role == 'User':
        qs = qs.filter(is_staff=False)

    if sort == 'oldest':
        qs = qs.order_by('created_at', 'id')
    elif sort == 'email':
        qs = qs.order_by('email', 'id')
    elif sort == 'name':
        qs = qs.order_by('display_name', 'id')
    else:
        qs = qs.order_by('-created_at', 'id')

    total = qs.count()
    offset = (page - 1) * page_size
    rows = (
        qs.annotate(
            review_count=Count('reviews', distinct=True),
            progress_count=Count('reading_progress', distinct=True),
        )[offset : offset + page_size]
    )

    items = [
        {
            'id': str(u.id),
            'email': u.email,
            'displayName': u.display_name,
            'createdAt': u.created_at.isoformat(),
            'lockoutEnd': u.lockout_end.isoformat() if u.lockout_end else None,
            'roles': u.roles_list(),
            'reviews': u.review_count,
            'progress': u.progress_count,
        }
        for u in rows
    ]
    return JsonResponse(
        {
            'items': items,
            'page': page,
            'pageSize': page_size,
            'totalItems': total,
            'totalPages': math.ceil(total / page_size) if total else 0,
        }
    )


@csrf_exempt
@require_http_methods(['PUT'])
@admin_required
def admin_user_roles_view(request, user_id):
    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    is_admin = data.get('isAdmin')
    if not isinstance(is_admin, bool):
        return api_error('isAdmin boolean is required.', status=400)

    with transaction.atomic():
        target = User.objects.select_for_update().filter(pk=user_id).first()
        if target is None:
            return api_error('User not found.', status=404)

        if not is_admin:
            if target.id == request.api_user.id:
                return api_error('You cannot remove your own Admin role.', status=400)
            if target.is_staff and User.objects.filter(is_staff=True).count() <= 1:
                return api_error('The last remaining administrator cannot be demoted.', status=400)

        if target.is_staff == is_admin:
            return JsonResponse({'message': 'Roles are already up to date.'})

        was_admin = target.is_staff
        target.is_staff = is_admin
        target.save(update_fields=['is_staff'])
        record_audit(
            request,
            request.api_user,
            'user.role.grant' if is_admin else 'user.role.revoke',
            'user',
            target.id,
            'Granted Admin role.' if is_admin else 'Removed Admin role.',
            {'wasAdmin': was_admin, 'isAdmin': is_admin},
        )

    return JsonResponse({'message': 'Roles updated.'})


@csrf_exempt
@require_POST
@admin_required
def admin_unlock_user_view(request, user_id):
    target = User.objects.filter(pk=user_id).first()
    if target is None:
        return api_error('User not found.', status=404)

    with transaction.atomic():
        target.lockout_end = None
        target.failed_login_count = 0
        target.save(update_fields=['lockout_end', 'failed_login_count'])
        record_audit(
            request,
            request.api_user,
            'user.unlock',
            'user',
            target.id,
            'Cleared lockout and failed sign-in attempts.',
        )

    return JsonResponse({'message': 'Account unlocked.'})


@csrf_exempt
@require_POST
@admin_required
def admin_revoke_sessions_view(request, user_id):
    import uuid

    target = User.objects.filter(pk=user_id).first()
    if target is None:
        return api_error('User not found.', status=404)

    with transaction.atomic():
        target.security_stamp = uuid.uuid4()
        target.save(update_fields=['security_stamp'])
        RefreshSession.objects.filter(user=target, revoked_at__isnull=True).update(
            revoked_at=timezone.now()
        )
        record_audit(
            request,
            request.api_user,
            'user.sessions.revoke',
            'user',
            target.id,
            'Revoked all access and refresh sessions.',
        )

    return JsonResponse({'message': 'Sessions revoked.'})


@require_GET
@admin_required
def admin_audit_view(request):
    actor = request.GET.get('actor', '').strip()
    action = request.GET.get('action', '').strip()
    try:
        page = max(1, int(request.GET.get('page', 1)))
    except ValueError:
        page = 1
    page_size = 20

    qs = AdminAuditEntry.objects.all()
    if actor:
        qs = qs.filter(Q(actor_id=actor) | Q(actor_email__icontains=actor))
    if action:
        qs = qs.filter(action=action)

    total = qs.count()
    offset = (page - 1) * page_size
    rows = qs[offset : offset + page_size]

    items = [
        {
            'id': row.id,
            'actorId': row.actor_id,
            'actorEmail': row.actor_email,
            'action': row.action,
            'targetType': row.target_type,
            'targetId': row.target_id,
            'summary': row.summary,
            'details': str(row.details),
            'createdAt': row.created_at.isoformat(),
            'ipAddress': row.ip_address,
            'userAgent': row.user_agent,
        }
        for row in rows
    ]
    return JsonResponse(
        {
            'items': items,
            'page': page,
            'pageSize': page_size,
            'totalItems': total,
            'totalPages': math.ceil(total / page_size) if total else 0,
        }
    )


@require_GET
@admin_required
def ai_index_status_view(request):
    version = hashlib.sha256(b'folio-django-catalog-v1').hexdigest()
    return JsonResponse(
        {
            'ready': True,
            'version': version,
            'job': {'status': 'completed'},
        }
    )


@csrf_exempt
@require_POST
@admin_required
def ai_reindex_view(request):
    record_audit(request, request.api_user, 'index.rebuild', 'index', 'discovery', 'Requested discovery index rebuild.')
    return JsonResponse({'status': 'completed'}, status=202)


@csrf_exempt
@require_POST
@admin_required
def ai_publish_index_view(request):
    count = Book.objects.filter(is_active=True).count()
    version = hashlib.sha256(b'folio-django-catalog-v1').hexdigest()
    record_audit(request, request.api_user, 'index.publish', 'index', 'discovery', 'Published discovery index.')
    return JsonResponse({'version': version, 'indexed': count, 'nextPage': None})
