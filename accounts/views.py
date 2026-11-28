import secrets
from datetime import timedelta
from pathlib import Path

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.validators import validate_email
from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Count, Q
from django.http import FileResponse, HttpResponse, JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from administration.models import record_audit
from catalog.models import Book, Genre
from community.models import Review
from folio.api_utils import (
    api_error,
    create_access_token,
    detect_image_extension,
    hash_token,
    json_body,
    jwt_required,
    validate_strong_password,
)
from reading.models import ReadingProgress

from .models import ReadingPreferences, RefreshSession, User

REFRESH_COOKIE = 'booknerd_refresh'


def user_dto(user):
    needs_onboarding = (
        not ReadingPreferences.objects.filter(user=user).exists()
        and not ReadingProgress.objects.filter(user=user).exists()
        and not Review.objects.filter(user=user, moderation_status='Visible').exists()
    )
    return {
        'id': str(user.id),
        'email': user.email,
        'displayName': user.display_name,
        'readingGoal': user.reading_goal,
        'spoilerShield': user.spoiler_shield,
        'needsOnboarding': needs_onboarding,
        'avatarUrl': f'/api/profiles/{user.id}/avatar' if user.avatar_path else None,
        'roles': user.roles_list(),
    }


def _issue_session(response, user, family_id=None, request=None):
    raw_refresh = secrets.token_urlsafe(48)
    kwargs = {
        'user': user,
        'token_hash': hash_token(raw_refresh),
        'expires_at': timezone.now() + timedelta(days=settings.JWT_REFRESH_TTL_DAYS),
    }
    if family_id is not None:
        kwargs['family_id'] = family_id
    RefreshSession.objects.create(**kwargs)

    is_secure = (not settings.DEBUG) or (request.is_secure() if request else False)
    response.set_cookie(
        REFRESH_COOKIE,
        raw_refresh,
        max_age=settings.JWT_REFRESH_TTL_DAYS * 86400,
        path='/api/auth',
        httponly=True,
        samesite='Strict',
        secure=is_secure,
    )


def _clear_refresh_cookie(response, request=None):
    is_secure = (not settings.DEBUG) or (request.is_secure() if request else False)
    response.delete_cookie(REFRESH_COOKIE, path='/api/auth', samesite='Strict')
    if is_secure:
        response.cookies[REFRESH_COOKIE]['secure'] = True


@csrf_exempt
@require_POST
def register_view(request):
    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    email = str(data.get('email', '')).strip().lower()
    display_name = str(data.get('displayName', '')).strip()
    password = str(data.get('password', ''))

    try:
        validate_email(email)
    except ValidationError:
        return api_error('Enter a valid email address.', status=400)

    if not (2 <= len(display_name) <= 80):
        return api_error('Display name must be between 2 and 80 characters.', status=400)

    pw_errors = validate_strong_password(password)
    if pw_errors:
        return api_error('Password does not meet requirements.', status=400, errors=pw_errors)

    if User.objects.filter(email__iexact=email).exists():
        return api_error('An account with this email already exists.', status=400)

    user = User.objects.create_user(
        username=email,
        email=email,
        password=password,
        display_name=display_name,
    )
    access_token = create_access_token(user)
    resp = JsonResponse(
        {
            'accessToken': access_token,
            'user': user_dto(user),
            'expiresIn': settings.JWT_ACCESS_TTL_SECONDS,
        }
    )
    _issue_session(resp, user, request=request)
    return resp


@csrf_exempt
@require_POST
def login_view(request):
    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    email = str(data.get('email', '')).strip().lower()
    password = str(data.get('password', ''))

    user = User.objects.filter(email__iexact=email).first()
    if user is None:
        return api_error(
            'Email or password is incorrect, or the account is temporarily locked.',
            status=401,
        )

    now = timezone.now()
    if user.lockout_end and user.lockout_end > now:
        return api_error(
            'Email or password is incorrect, or the account is temporarily locked.',
            status=401,
        )

    if not user.check_password(password):
        user.failed_login_count += 1
        if user.failed_login_count >= 5:
            user.lockout_end = now + timedelta(minutes=15)
        user.save(update_fields=['failed_login_count', 'lockout_end'])
        return api_error(
            'Email or password is incorrect, or the account is temporarily locked.',
            status=401,
        )

    if user.failed_login_count or user.lockout_end:
        user.failed_login_count = 0
        user.lockout_end = None
        user.save(update_fields=['failed_login_count', 'lockout_end'])

    access_token = create_access_token(user)
    resp = JsonResponse(
        {
            'accessToken': access_token,
            'user': user_dto(user),
            'expiresIn': settings.JWT_ACCESS_TTL_SECONDS,
        }
    )
    _issue_session(resp, user, request=request)
    return resp


@csrf_exempt
@require_POST
def refresh_view(request):
    if request.headers.get('X-BookNerd-Client') != 'web':
        return api_error('Missing client header.', status=400)

    raw_cookie = request.COOKIES.get(REFRESH_COOKIE)
    if not raw_cookie:
        return HttpResponse(status=401)

    token_hash = hash_token(raw_cookie)
    with transaction.atomic():
        session = (
            RefreshSession.objects.select_for_update()
            .select_related('user')
            .filter(token_hash=token_hash)
            .first()
        )
        now = timezone.now()
        if session is None or session.expires_at <= now:
            resp = HttpResponse(status=401)
            _clear_refresh_cookie(resp, request=request)
            return resp

        if session.revoked_at is not None:
            RefreshSession.objects.filter(family_id=session.family_id, revoked_at__isnull=True).update(
                revoked_at=now
            )
            resp = HttpResponse(status=401)
            _clear_refresh_cookie(resp, request=request)
            return resp

        user = session.user
        if not user.is_active or (user.lockout_end and user.lockout_end > now):
            resp = HttpResponse(status=401)
            _clear_refresh_cookie(resp, request=request)
            return resp

        session.revoked_at = now
        session.save(update_fields=['revoked_at'])

        resp = JsonResponse(
            {
                'accessToken': create_access_token(user),
                'user': user_dto(user),
                'expiresIn': settings.JWT_ACCESS_TTL_SECONDS,
            }
        )
        _issue_session(resp, user, family_id=session.family_id, request=request)
        return resp


@csrf_exempt
@require_POST
def logout_view(request):
    if request.headers.get('X-BookNerd-Client') != 'web':
        return HttpResponse(status=400)

    raw_cookie = request.COOKIES.get(REFRESH_COOKIE)
    if raw_cookie:
        session = RefreshSession.objects.filter(token_hash=hash_token(raw_cookie)).first()
        if session is not None:
            RefreshSession.objects.filter(family_id=session.family_id, revoked_at__isnull=True).update(
                revoked_at=timezone.now()
            )

    resp = HttpResponse(status=204)
    _clear_refresh_cookie(resp, request=request)
    return resp


@require_GET
@jwt_required
def me_view(request):
    return JsonResponse(user_dto(request.api_user))


@csrf_exempt
@require_http_methods(['PUT'])
@jwt_required
def profile_view(request):
    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    display_name = str(data.get('displayName', '')).strip()
    if not (2 <= len(display_name) <= 80):
        return api_error('Display name must be between 2 and 80 characters.', status=400)

    try:
        reading_goal = int(data.get('readingGoal', request.api_user.reading_goal))
    except (TypeError, ValueError):
        return api_error('Reading goal must be a number.', status=400)

    if not (1 <= reading_goal <= 1000):
        return api_error('Reading goal must be between 1 and 1000.', status=400)

    spoiler_shield = bool(data.get('spoilerShield', request.api_user.spoiler_shield))
    user = request.api_user
    user.display_name = display_name
    user.reading_goal = reading_goal
    user.spoiler_shield = spoiler_shield
    user.save(update_fields=['display_name', 'reading_goal', 'spoiler_shield'])
    return JsonResponse(user_dto(user))


@csrf_exempt
@require_POST
def forgot_password_view(request):
    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    email = str(data.get('email', '')).strip().lower()
    user = User.objects.filter(email__iexact=email).first()
    if user is not None:
        default_token_generator.make_token(user)
    return JsonResponse({'message': 'If that account exists, a password reset link has been sent.'})


@csrf_exempt
@require_POST
def reset_password_view(request):
    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    email = str(data.get('email', '')).strip().lower()
    token = str(data.get('token', '')).strip()
    password = str(data.get('password', ''))

    user = User.objects.filter(email__iexact=email).first()
    if user is None or not default_token_generator.check_token(user, token):
        return api_error('Reset link is invalid or expired.', status=400)

    pw_errors = validate_strong_password(password)
    if pw_errors:
        return api_error('Password does not meet requirements.', status=400, errors=pw_errors)

    user.set_password(password)
    user.save(update_fields=['password'])
    RefreshSession.objects.filter(user=user, revoked_at__isnull=True).update(revoked_at=timezone.now())

    resp = JsonResponse({'message': 'Password updated. Please sign in again.'})
    _clear_refresh_cookie(resp, request=request)
    return resp


@csrf_exempt
@require_POST
def admin_register_view(request):
    from folio.api_utils import _user_from_request

    creator = _user_from_request(request)
    if not settings.DEBUG:
        if creator is None:
            return api_error('Sign in as an administrator to create another administrator account.', status=401)
        if not creator.is_staff:
            return api_error('Administrator access is required to create this account.', status=403)

    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    email = str(data.get('email', '')).strip().lower()
    display_name = str(data.get('displayName', '')).strip()
    password = str(data.get('password', ''))

    try:
        validate_email(email)
    except ValidationError:
        return api_error('Enter a valid email address.', status=400)

    if len(display_name) < 2 or len(display_name) > 80:
        return api_error('Enter a display name with at least two characters.', status=400)

    pw_errors = validate_strong_password(password)
    if pw_errors:
        return api_error('Could not create administrator account.', status=400, errors=pw_errors)

    with transaction.atomic():
        if User.objects.filter(email__iexact=email).exists():
            return api_error(
                'This email already has an account. Sign in, or ask an administrator to update its access in Users.',
                status=409,
            )
        user = User.objects.create_user(
            username=email,
            email=email,
            password=password,
            display_name=display_name,
            is_staff=True,
        )
        record_audit(
            request,
            creator or user,
            'admin.register',
            'user',
            user.id,
            'Created an administrator account.',
        )

    return JsonResponse({'message': 'Administrator account created. You can now sign in.'})


@require_GET
def avatar_view(request, user_id):
    user = User.objects.filter(pk=user_id).first()
    if user is None or not user.avatar_path:
        return HttpResponse(status=404)

    file_path = Path(settings.MEDIA_ROOT) / user.avatar_path
    if not file_path.exists():
        return HttpResponse(status=404)

    ext = file_path.suffix.lower()
    content_type = 'image/png' if ext == '.png' else 'image/webp' if ext == '.webp' else 'image/jpeg'
    return FileResponse(file_path.open('rb'), content_type=content_type)


@csrf_exempt
@require_POST
@jwt_required
def upload_avatar_view(request):
    uploaded = request.FILES.get('file')
    if uploaded is None:
        return api_error('Choose a PNG, JPEG, or WebP up to 2 MB.', status=400)

    content = uploaded.read()
    ext = detect_image_extension(content)
    if ext is None:
        return api_error('Choose a PNG, JPEG, or WebP up to 2 MB.', status=400)

    avatars_dir = Path(settings.MEDIA_ROOT) / 'uploads' / 'avatars'
    avatars_dir.mkdir(parents=True, exist_ok=True)
    filename = f'{request.api_user.id}_{secrets.token_hex(8)}{ext}'
    target = avatars_dir / filename
    target.write_bytes(content)

    old_path = request.api_user.avatar_path
    request.api_user.avatar_path = f'uploads/avatars/{filename}'
    request.api_user.save(update_fields=['avatar_path'])

    if old_path:
        old_file = Path(settings.MEDIA_ROOT) / old_path
        if old_file.exists():
            old_file.unlink(missing_ok=True)

    return JsonResponse({'avatarUrl': f'/api/profiles/{request.api_user.id}/avatar'})


@csrf_exempt
@require_http_methods(['GET', 'PUT'])
@jwt_required
def preferences_view(request):
    if request.method == 'GET':
        saved = ReadingPreferences.objects.filter(user=request.api_user).first()
        return JsonResponse(
            {
                'genreIds': saved.genre_ids if saved else [],
                'authors': saved.authors if saved else [],
                'bookIds': saved.book_ids if saved else [],
                'completed': saved is not None,
            }
        )

    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    genre_ids = sorted({int(g) for g in data.get('genreIds', [])})[:5]
    authors = sorted({str(a).strip() for a in data.get('authors', []) if str(a).strip()})[:3]
    book_ids = sorted({int(b) for b in data.get('bookIds', [])})[:3]

    if Genre.objects.filter(pk__in=genre_ids).exclude(name='Unclassified').count() != len(genre_ids):
        return api_error('Some genre choices are no longer available.', status=400)
    if Book.objects.filter(is_active=True, pk__in=book_ids).count() != len(book_ids):
        return api_error('Some book choices are no longer available.', status=400)
    valid_authors = set(
        Book.objects.filter(is_active=True, author__in=authors).values_list('author', flat=True)
    )
    if len(valid_authors) != len(authors):
        return api_error('Choose authors from the catalog.', status=400)

    ReadingPreferences.objects.update_or_create(
        user=request.api_user,
        defaults={
            'genre_ids': genre_ids,
            'authors': authors,
            'book_ids': book_ids,
        },
    )
    return HttpResponse(status=204)


@require_GET
@jwt_required
def preferences_options_view(request):
    search = request.GET.get('search', '').strip()
    active_books = Book.objects.filter(is_active=True)
    matching = active_books
    if search:
        matching = matching.filter(Q(title__icontains=search) | Q(author__icontains=search))

    popular_books = (
        matching.annotate(
            engagement=Count('reviews', filter=Q(reviews__moderation_status='Visible'), distinct=True)
            + Count('reading_progress', filter=~Q(reading_progress__status='want'), distinct=True)
        )
        .order_by('-engagement', 'title', 'id')[:24]
    )

    genres = list(
        Genre.objects.exclude(name='Unclassified').order_by('id').values('id', 'name')
    )
    authors = list(
        active_books.order_by('author').values_list('author', flat=True).distinct()[:500]
    )
    return JsonResponse(
        {
            'genres': [{'genreId': g['id'], 'name': g['name']} for g in genres],
            'authors': authors,
            'books': [{'bookId': b.id, 'title': b.title, 'author': b.author} for b in popular_books],
        }
    )
