import json
import math
import re
import secrets
import zipfile
from io import BytesIO
from pathlib import Path

import requests
from django.conf import settings
from django.db import transaction
from django.db.models import Avg, Q
from django.http import FileResponse, HttpResponse, JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from administration.models import record_audit
from folio.api_utils import admin_required, api_error, detect_image_extension, json_body

from .models import Book, Genre, NARRATIVE_TAGS, StoryTag
from .serializers import serialize_book, serialize_books, serialize_genre

MOOD_RULES = [
    {
        'id': 'cozy',
        'label': 'Cozy & gentle',
        'description': 'A little comfort, warmth, and companionship.',
        'pattern': re.compile(r'\b(?:cozy|cosy|gentle|heartwarming|warmth|friendship|comfort|charming|idyllic|humorous|humor)\b', re.I),
    },
    {
        'id': 'hopeful',
        'label': 'Hopeful',
        'description': 'Stories of courage, growth, and new beginnings.',
        'pattern': re.compile(r'\b(?:hope|hopeful|redemption|resilience|renewal|optimism|optimistic|perseverance|courage|personal growth|new beginning|second chance)\b', re.I),
    },
    {
        'id': 'adventurous',
        'label': 'Adventurous',
        'description': 'Journeys, discoveries, and the thrill of the unknown.',
        'pattern': re.compile(r'\b(?:adventure|adventures|adventurous|journey|journeys|quest|voyage|expedition|exploration|discovery|discoveries)\b', re.I),
    },
    {
        'id': 'romantic',
        'label': 'Romantic',
        'description': 'Connection, longing, and matters of the heart.',
        'pattern': re.compile(r'\b(?:love|romance|romantic|courtship|passion|longing|affection)\b', re.I),
    },
    {
        'id': 'reflective',
        'label': 'Reflective',
        'description': 'Questions about life, identity, and what matters.',
        'pattern': re.compile(r'\b(?:reflection|reflective|philosophy|philosophical|introspection|identity|morality|meaning|contemplation|self-discovery|memoir|autobiography)\b', re.I),
    },
    {
        'id': 'suspenseful',
        'label': 'Suspenseful',
        'description': 'Secrets, danger, and unanswered questions.',
        'pattern': re.compile(r'\b(?:suspense|suspenseful|mystery|mysterious|murder|danger|secret|secrets|crime|terror|intrigue|investigation)\b', re.I),
    },
    {
        'id': 'melancholic',
        'label': 'Melancholic',
        'description': 'Bittersweet stories of loss, longing, and remembrance.',
        'pattern': re.compile(r'\b(?:loss|grief|melancholy|melancholic|tragedy|tragic|sorrow|loneliness|bittersweet|mourning|heartbreak)\b', re.I),
    },
]

_GUTENBERG_CACHE = None


def load_saved_gutenberg():
    global _GUTENBERG_CACHE
    if _GUTENBERG_CACHE is None:
        path = Path(settings.DATA_DIR) / 'GutenbergCatalog.json'
        if path.exists():
            _GUTENBERG_CACHE = json.loads(path.read_text(encoding='utf-8'))
        else:
            _GUTENBERG_CACHE = []
    return _GUTENBERG_CACHE


def match_moods(description):
    text = description or ''
    return [rule['id'] for rule in MOOD_RULES if rule['pattern'].search(text)]


def _map_free_book(entry):
    book_id = entry['id']
    public_domain = entry.get('copyright') is False
    formats = entry.get('formats') or {}
    text_url = None
    for fmt, url in formats.items():
        if fmt.lower().startswith('text/plain') and isinstance(url, str) and 'gutenberg.org' in url:
            text_url = url
            if 'utf-8' in fmt.lower():
                break
    readable = bool(public_domain and text_url)
    authors = ', '.join(a.get('name', '') for a in entry.get('authors', []) if a.get('name'))
    summaries = entry.get('summaries') or []
    summary = summaries[0] if summaries else 'Explore this edition in the Project Gutenberg collection.'
    return {
        'id': book_id,
        'title': entry.get('title') or 'Untitled',
        'author': authors,
        'description': summary,
        'sourceUrl': f'https://www.gutenberg.org/ebooks/{book_id}',
        'canRead': readable,
        'availability': 'on-platform' if readable else 'external',
        'license': (
            'Public domain in the USA; Project Gutenberg terms apply. Check availability for your location.'
            if public_domain
            else 'See source for usage terms.'
        ),
        'moods': match_moods(summary),
    }, text_url


def _filter_books_queryset(request):
    qs = Book.objects.select_related('genre').prefetch_related('story_tags').filter(is_active=True)
    if request.GET.get('readableOnly', '').lower() == 'true':
        qs = qs.filter(
            is_free=True,
            file_format='txt',
            file_path__isnull=False,
            license__isnull=False,
        ).exclude(file_path='').exclude(license='')

    genre_param = request.GET.get('genre')
    if genre_param and genre_param.isdigit():
        qs = qs.filter(genre_id=int(genre_param))

    genre_ids = [int(g) for g in request.GET.getlist('genres') if g.isdigit()]
    if genre_ids:
        qs = qs.filter(genre_id__in=genre_ids)

    is_free = request.GET.get('isFree')
    if is_free in ('true', 'false'):
        qs = qs.filter(is_free=(is_free == 'true'))

    pub_from = request.GET.get('publishedFrom')
    if pub_from:
        qs = qs.filter(published_date__gte=pub_from[:10])
    pub_to = request.GET.get('publishedTo')
    if pub_to:
        qs = qs.filter(published_date__lte=pub_to[:10])

    max_read = request.GET.get('maxReadTime')
    if max_read and max_read.isdigit():
        qs = qs.filter(read_time_minutes__gt=0, read_time_minutes__lte=int(max_read))

    search = request.GET.get('search', '').strip()
    if search:
        qs = qs.filter(
            Q(title__icontains=search)
            | Q(author__icontains=search)
            | Q(isbn__icontains=search)
        )

    min_rating = request.GET.get('minRating')
    if min_rating:
        try:
            min_val = float(min_rating)
            qs = qs.annotate(
                live_avg=Avg('reviews__stars', filter=Q(reviews__moderation_status='Visible'))
            ).filter(Q(live_avg__gte=min_val) | Q(live_avg__isnull=True, seed_average_rating__gte=min_val))
        except ValueError:
            pass

    sort = request.GET.get('sort', 'rating')
    if sort == 'title':
        qs = qs.order_by('title', 'id')
    elif sort == 'newest':
        qs = qs.order_by('-created_date', 'id')
    else:
        qs = qs.order_by('-seed_average_rating', 'id')
    return qs


@require_GET
def home_view(request):
    active = Book.objects.select_related('genre').prefetch_related('story_tags').filter(is_active=True)
    featured = active.order_by('-is_free', '-seed_average_rating', 'id')[:8]
    staff_picks = active.filter(badge='New').order_by('id')[:6]
    top_ten = active.order_by('-seed_average_rating', 'id')[:10]
    genres = Genre.objects.order_by('name')

    return JsonResponse(
        {
            'featuredBooks': serialize_books(featured),
            'staffPicks': serialize_books(staff_picks),
            'topTenBooks': serialize_books(top_ten),
            'genres': [serialize_genre(g) for g in genres],
        }
    )


@require_GET
def genres_list_view(request):
    genres = Genre.objects.order_by('name')
    return JsonResponse([serialize_genre(g) for g in genres], safe=False)


@require_GET
def genre_books_view(request, genre_id):
    if not Genre.objects.filter(pk=genre_id).exists():
        return api_error(f'Genre {genre_id} was not found.', status=404)
    books = (
        Book.objects.select_related('genre')
        .prefetch_related('story_tags')
        .filter(is_active=True, genre_id=genre_id)
        .order_by('title', 'id')
    )
    return JsonResponse(serialize_books(books), safe=False)


@csrf_exempt
@require_http_methods(['GET', 'POST'])
def books_collection_view(request):
    if request.method == 'GET':
        qs = _filter_books_queryset(request)
        try:
            page = max(1, int(request.GET.get('page', 1)))
        except ValueError:
            page = 1
        try:
            page_size = min(100, max(1, int(request.GET.get('pageSize', 12))))
        except ValueError:
            page_size = 12

        total = qs.count()
        offset = (page - 1) * page_size
        items = serialize_books(qs[offset : offset + page_size])
        return JsonResponse(
            {
                'items': items,
                'page': page,
                'pageSize': page_size,
                'totalItems': total,
                'totalPages': math.ceil(total / page_size) if total else 0,
            }
        )

    return _create_book(request)


@admin_required
def _create_book(request):
    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    title = str(data.get('title', '')).strip()
    author = str(data.get('author', '')).strip()
    if not title or not author:
        return api_error('Title and author are required.', status=400)

    is_free = bool(data.get('isFree', False))
    license_text = str(data.get('license') or '').strip()
    if is_free and not license_text:
        return api_error('Free books require a license or public domain statement.', status=400)

    tags = list(dict.fromkeys(data.get('storyStructureTags') or []))
    if any(t not in NARRATIVE_TAGS for t in tags):
        return api_error('Choose supported narrative tags.', status=400)

    genre_id = int(data.get('genreType') or data.get('genreId') or 1)
    genre = Genre.objects.filter(pk=genre_id).first() or Genre.objects.first()
    pub_raw = str(data.get('publishedDate') or timezone.now().date().isoformat())[:10]

    with transaction.atomic():
        book = Book.objects.create(
            title=title[:200],
            author=author[:100],
            description=str(data.get('description', ''))[:1000],
            genre=genre,
            isbn=data.get('isbn') or None,
            published_date=pub_raw,
            is_free=is_free,
            is_active=bool(data.get('isActive', True)),
            license=license_text or None,
            read_time_minutes=max(0, int(data.get('readTimeMinutes') or 0)),
            chapter_count=max(0, int(data.get('chapterCount') or 0)),
            cover_color=str(data.get('coverColor') or '#244c3d')[:50],
        )
        for tag in tags:
            StoryTag.objects.create(book=book, name=tag)
        record_audit(request, request.api_user, 'book.create', 'book', book.id, 'Created catalog book.')

    return JsonResponse({'bookId': book.id}, status=201)


@csrf_exempt
@require_http_methods(['GET', 'PUT', 'DELETE'])
def book_detail_view(request, book_id):
    if request.method == 'GET':
        book = (
            Book.objects.select_related('genre')
            .prefetch_related('story_tags')
            .filter(pk=book_id, is_active=True)
            .first()
        )
        if book is None:
            return HttpResponse(status=404)
        return JsonResponse(serialize_book(book))

    if request.method == 'PUT':
        return _update_book(request, book_id)

    return _delete_book(request, book_id)


@admin_required
def _update_book(request, book_id):
    book = Book.objects.prefetch_related('story_tags').filter(pk=book_id).first()
    if book is None:
        return HttpResponse(status=404)

    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    title = str(data.get('title', '')).strip()
    author = str(data.get('author', '')).strip()
    if not title or not author:
        return api_error('Title and author are required.', status=400)

    is_free = bool(data.get('isFree', False))
    license_text = str(data.get('license') or '').strip()
    if is_free and not license_text:
        return api_error('Free books require a license or public domain statement.', status=400)

    tags = list(dict.fromkeys(data.get('storyStructureTags') or []))
    if any(t not in NARRATIVE_TAGS for t in tags):
        return api_error('Choose supported narrative tags.', status=400)

    genre_id = int(data.get('genreType') or data.get('genreId') or book.genre_id)
    genre = Genre.objects.filter(pk=genre_id).first() or book.genre

    with transaction.atomic():
        book.title = title[:200]
        book.author = author[:100]
        book.description = str(data.get('description', ''))[:1000]
        book.genre = genre
        book.isbn = data.get('isbn') or None
        if data.get('publishedDate'):
            book.published_date = str(data['publishedDate'])[:10]
        book.is_free = is_free
        book.is_active = bool(data.get('isActive', True))
        book.license = license_text or None
        book.read_time_minutes = max(0, int(data.get('readTimeMinutes') or 0))
        book.chapter_count = max(0, int(data.get('chapterCount') or 0))
        book.cover_color = str(data.get('coverColor') or '#244c3d')[:50]
        book.save()

        book.story_tags.exclude(name__in=tags).delete()
        existing = set(book.story_tags.values_list('name', flat=True))
        for tag in tags:
            if tag not in existing:
                StoryTag.objects.create(book=book, name=tag)

        record_audit(request, request.api_user, 'book.update', 'book', book.id, 'Updated catalog book.')

    return HttpResponse(status=204)


@admin_required
def _delete_book(request, book_id):
    book = Book.objects.filter(pk=book_id).first()
    if book is None:
        return HttpResponse(status=404)
    book.is_active = False
    book.save(update_fields=['is_active'])
    record_audit(request, request.api_user, 'book.hide', 'book', book.id, 'Hid catalog book.')
    return HttpResponse(status=204)


@require_GET
@admin_required
def books_manage_view(request):
    qs = Book.objects.select_related('genre').prefetch_related('story_tags').all()
    search = request.GET.get('search', '').strip()
    if search:
        qs = qs.filter(Q(title__icontains=search) | Q(author__icontains=search))
    try:
        page = max(1, int(request.GET.get('page', 1)))
    except ValueError:
        page = 1
    page_size = 12
    total = qs.count()
    offset = (page - 1) * page_size
    items = serialize_books(qs.order_by('title', 'id')[offset : offset + page_size])
    return JsonResponse(
        {
            'items': items,
            'page': page,
            'totalPages': math.ceil(total / page_size) if total else 0,
        }
    )


@require_GET
def books_genres_view(request):
    genres = Genre.objects.order_by('id')
    return JsonResponse(
        [{'value': g.id, 'name': g.name.replace(' ', '').replace('-', ''), 'genreId': g.id} for g in genres],
        safe=False,
    )


@require_GET
def books_featured_view(request):
    books = (
        Book.objects.select_related('genre')
        .prefetch_related('story_tags')
        .filter(is_active=True)
        .order_by('-is_free', '-seed_average_rating', 'id')[:8]
    )
    return JsonResponse(serialize_books(books), safe=False)


@require_GET
def books_top_ten_view(request):
    books = (
        Book.objects.select_related('genre')
        .prefetch_related('story_tags')
        .filter(is_active=True)
        .order_by('-seed_average_rating', 'id')[:10]
    )
    return JsonResponse(serialize_books(books), safe=False)


@require_GET
def book_read_view(request, book_id):
    book = Book.objects.filter(pk=book_id, is_active=True).first()
    if book is None:
        return HttpResponse(status=404)
    if not book.is_free or not (book.license or '').strip():
        return api_error('This book is not licensed for free reading.', status=403)
    if not book.file_path:
        return api_error('No reading file has been uploaded.', status=404)

    file_path = Path(settings.MEDIA_ROOT) / book.file_path
    if not file_path.exists():
        return api_error('The reading file could not be found.', status=404)

    content_type = (
        'application/epub+zip'
        if book.file_format == 'epub'
        else 'application/pdf'
        if book.file_format == 'pdf'
        else 'text/plain; charset=utf-8'
    )
    response = FileResponse(file_path.open('rb'), content_type=content_type)
    response['X-Content-Type-Options'] = 'nosniff'
    return response


@csrf_exempt
@require_http_methods(['GET', 'POST'])
def book_cover_view(request, book_id):
    if request.method == 'POST':
        return book_upload_cover_view(request, book_id)

    book = Book.objects.filter(pk=book_id, is_active=True).first()
    if book is None or not book.cover_path:
        return HttpResponse(status=404)
    file_path = Path(settings.MEDIA_ROOT) / book.cover_path
    if not file_path.exists():
        return HttpResponse(status=404)
    ext = file_path.suffix.lower()
    content_type = 'image/png' if ext == '.png' else 'image/webp' if ext == '.webp' else 'image/jpeg'
    return FileResponse(file_path.open('rb'), content_type=content_type)


@csrf_exempt
@require_POST
@admin_required
def book_upload_file_view(request, book_id):
    book = Book.objects.filter(pk=book_id).first()
    if book is None:
        return HttpResponse(status=404)
    uploaded = request.FILES.get('file')
    if uploaded is None:
        return api_error('Choose a file up to 30 MB.', status=400)

    content = uploaded.read()
    if not (0 < len(content) <= 30_000_000):
        return api_error('Choose a file up to 30 MB.', status=400)

    ext = Path(uploaded.name).suffix.lower()
    if ext not in ('.pdf', '.epub', '.txt'):
        return api_error('Use PDF, EPUB, or plain text.', status=400)
    if ext == '.pdf' and not content.startswith(b'%PDF-'):
        return api_error('Invalid PDF.', status=400)
    if ext == '.txt' and b'\x00' in content:
        return api_error('Use UTF-8 plain text.', status=400)
    if ext == '.epub':
        try:
            with zipfile.ZipFile(BytesIO(content), 'r') as archive:
                if 'mimetype' not in archive.namelist():
                    return api_error('Invalid EPUB container.', status=400)
                if archive.read('mimetype').decode('utf-8', errors='ignore').strip() != 'application/epub+zip':
                    return api_error('Invalid EPUB mimetype.', status=400)
        except zipfile.BadZipFile:
            return api_error('Invalid EPUB archive.', status=400)

    books_dir = Path(settings.MEDIA_ROOT) / 'uploads' / 'books'
    books_dir.mkdir(parents=True, exist_ok=True)
    filename = f'book_{book.id}_{secrets.token_hex(8)}{ext}'
    (books_dir / filename).write_bytes(content)

    old_path = book.file_path
    book.file_path = f'uploads/books/{filename}'
    book.file_format = ext[1:]
    book.save(update_fields=['file_path', 'file_format'])
    record_audit(
        request,
        request.api_user,
        'book.file.upload',
        'book',
        book.id,
        'Uploaded reading edition.',
        {'fileFormat': book.file_format},
    )
    if old_path and old_path.startswith('uploads/'):
        (Path(settings.MEDIA_ROOT) / old_path).unlink(missing_ok=True)

    return JsonResponse({'fileFormat': book.file_format})


@csrf_exempt
@require_POST
@admin_required
def book_upload_cover_view(request, book_id):
    book = Book.objects.filter(pk=book_id).first()
    if book is None:
        return HttpResponse(status=404)
    uploaded = request.FILES.get('file')
    if uploaded is None:
        return api_error('Choose a valid PNG, JPEG, or WebP image up to 2 MB.', status=400)

    content = uploaded.read()
    ext = detect_image_extension(content)
    if ext is None:
        return api_error('Choose a valid PNG, JPEG, or WebP image up to 2 MB.', status=400)

    covers_dir = Path(settings.MEDIA_ROOT) / 'uploads' / 'covers'
    covers_dir.mkdir(parents=True, exist_ok=True)
    filename = f'cover_{book.id}_{secrets.token_hex(8)}{ext}'
    (covers_dir / filename).write_bytes(content)

    old_path = book.cover_path
    book.cover_path = f'uploads/covers/{filename}'
    book.save(update_fields=['cover_path'])
    record_audit(request, request.api_user, 'book.cover.upload', 'book', book.id, 'Uploaded cover image.')
    if old_path and old_path.startswith('uploads/'):
        (Path(settings.MEDIA_ROOT) / old_path).unlink(missing_ok=True)

    return JsonResponse({'coverUrl': f'/api/books/{book.id}/cover'})


@require_GET
def free_books_moods_view(request):
    return JsonResponse(
        [{'id': m['id'], 'label': m['label'], 'description': m['description']} for m in MOOD_RULES],
        safe=False,
    )


@require_GET
def free_books_search_view(request):
    search = request.GET.get('search', '').strip().lower()
    mood = request.GET.get('mood', '').strip()
    readable_only = request.GET.get('readableOnly', '').lower() == 'true'
    try:
        page = max(1, int(request.GET.get('page', 1)))
    except ValueError:
        page = 1

    if mood and not any(r['id'] == mood for r in MOOD_RULES):
        return api_error('Choose a supported reading mood.', status=400)

    catalog = load_saved_gutenberg()
    mapped = []
    for entry in catalog:
        book_dto, _ = _map_free_book(entry)
        if readable_only and not book_dto['canRead']:
            continue
        if mood and mood not in book_dto['moods']:
            continue
        if search and search not in book_dto['title'].lower() and search not in book_dto['author'].lower():
            continue
        mapped.append(book_dto)

    page_size = 32
    offset = (page - 1) * page_size
    page_items = mapped[offset : offset + page_size]
    return JsonResponse(
        {
            'items': page_items,
            'page': page,
            'hasNext': offset + page_size < len(mapped),
            'totalItems': len(mapped),
            'cachedCatalog': True,
        }
    )


@require_GET
def free_book_detail_view(request, book_id):
    for entry in load_saved_gutenberg():
        if entry.get('id') == book_id:
            dto, _ = _map_free_book(entry)
            return JsonResponse(dto)
    try:
        resp = requests.get(f'https://gutendex.com/books/{book_id}/', timeout=8)
        if resp.status_code == 200:
            dto, _ = _map_free_book(resp.json())
            return JsonResponse(dto)
    except requests.RequestException:
        pass
    return api_error('Free book not found.', status=404)


@require_GET
def free_book_read_view(request, book_id):
    entry = next((e for e in load_saved_gutenberg() if e.get('id') == book_id), None)
    if entry is None:
        try:
            resp = requests.get(f'https://gutendex.com/books/{book_id}/', timeout=8)
            if resp.status_code == 200:
                entry = resp.json()
        except requests.RequestException:
            entry = None

    if entry is None:
        return api_error('This title has no supported plain-text edition.', status=404)

    dto, text_url = _map_free_book(entry)
    if not dto['canRead'] or not text_url:
        return api_error('This title has no supported plain-text edition.', status=404)

    try:
        resp = requests.get(text_url, timeout=15)
        if resp.status_code == 200 and resp.text.strip():
            return JsonResponse({'book': dto, 'text': resp.text[:500000]})
    except requests.RequestException:
        pass
    return api_error('The reading source is temporarily unavailable. Please try again.', status=502)


@require_GET
def dictionary_view(request, word):
    cleaned = word.strip()
    if not re.fullmatch(r"[a-zA-Z]+(?:['-][a-zA-Z]+)*", cleaned) or len(cleaned) > 60:
        return api_error('Enter a valid English word.', status=400)

    try:
        resp = requests.get(
            f'https://api.dictionaryapi.dev/api/v2/entries/en/{cleaned.lower()}',
            timeout=5,
        )
        if resp.status_code == 200:
            payload = resp.json()[0]
            definitions = []
            for meaning in payload.get('meanings', []):
                for df in meaning.get('definitions', [])[:3]:
                    definitions.append(
                        {
                            'partOfSpeech': meaning.get('partOfSpeech', ''),
                            'meaning': df.get('definition', ''),
                            'example': df.get('example'),
                        }
                    )
            return JsonResponse(
                {
                    'word': cleaned,
                    'phonetic': payload.get('phonetic'),
                    'definitions': definitions[:8],
                    'sourceUrl': 'https://dictionaryapi.dev/',
                }
            )
    except (requests.RequestException, ValueError, IndexError, KeyError):
        pass

    return api_error('No definition was found. Try another word.', status=404)
