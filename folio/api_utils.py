import hashlib
import json
from datetime import datetime, timedelta, timezone as dt_timezone
from functools import wraps

import jwt
from django.conf import settings
from django.contrib.auth import get_user_model
from django.http import JsonResponse
from django.utils import timezone


def json_body(request):
    if not request.body:
        return {}
    try:
        data = json.loads(request.body.decode('utf-8'))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError('Invalid JSON payload.') from exc
    if not isinstance(data, dict):
        raise ValueError('JSON body must be an object.')
    return data


def api_error(message, status=400, errors=None):
    payload = {'message': message}
    if errors:
        payload['errors'] = errors
    return JsonResponse(payload, status=status)


def hash_token(raw_token):
    return hashlib.sha256(raw_token.encode('utf-8')).hexdigest()


def create_access_token(user):
    now = datetime.now(dt_timezone.utc)
    roles = ['Admin', 'User'] if user.is_staff else ['User']
    payload = {
        'sub': str(user.id),
        'email': user.email,
        'stamp': str(user.security_stamp),
        'roles': roles,
        'iss': settings.JWT_ISSUER,
        'aud': settings.JWT_AUDIENCE,
        'iat': int(now.timestamp()),
        'exp': int((now + timedelta(seconds=settings.JWT_ACCESS_TTL_SECONDS)).timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm='HS256')


def _user_from_request(request):
    header = request.headers.get('Authorization', '')
    if not header.startswith('Bearer '):
        return None
    token = header[7:].strip()
    if not token:
        return None
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=['HS256'],
            issuer=settings.JWT_ISSUER,
            audience=settings.JWT_AUDIENCE,
        )
    except jwt.InvalidTokenError:
        return None

    User = get_user_model()
    user = User.objects.filter(pk=payload.get('sub'), is_active=True).first()
    if user is None:
        return None
    if str(user.security_stamp) != payload.get('stamp'):
        return None
    if user.lockout_end and user.lockout_end > timezone.now():
        return None
    return user


def jwt_optional(view_func):
    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        request.api_user = _user_from_request(request)
        return view_func(request, *args, **kwargs)

    return wrapper


def jwt_required(view_func):
    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        user = _user_from_request(request)
        if user is None:
            return api_error('Please sign in to continue.', status=401)
        request.api_user = user
        return view_func(request, *args, **kwargs)

    return wrapper


def admin_required(view_func):
    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        user = _user_from_request(request)
        if user is None:
            return api_error('Please sign in to continue.', status=401)
        if not user.is_staff:
            return api_error('Administrator access is required.', status=403)
        request.api_user = user
        return view_func(request, *args, **kwargs)

    return wrapper


def validate_strong_password(password):
    errors = []
    if len(password) < 12:
        errors.append('Password must be at least 12 characters long.')
    if not any(ch.isupper() for ch in password):
        errors.append('Password must include an uppercase letter.')
    if not any(ch.islower() for ch in password):
        errors.append('Password must include a lowercase letter.')
    if not any(ch.isdigit() for ch in password):
        errors.append('Password must include a digit.')
    if not any(not ch.isalnum() for ch in password):
        errors.append('Password must include a symbol.')
    return errors


def detect_image_extension(data):
    if len(data) < 12 or len(data) > 2_000_000:
        return None
    if data[:8] == b'\x89PNG\r\n\x1a\n':
        return '.png'
    if data[:3] == b'\xff\xd8\xff':
        return '.jpg'
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return '.webp'
    return None
