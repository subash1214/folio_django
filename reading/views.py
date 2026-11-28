import re
from datetime import datetime, timezone as dt_timezone

from django.db import transaction
from django.db.models import Sum
from django.http import HttpResponse, JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_http_methods

from catalog.models import Book
from catalog.serializers import serialize_books
from folio.api_utils import api_error, json_body, jwt_required

from .models import Bookmark, Highlight, JournalEntry, MarginalNote, ReadingEvent, ReadingProgress


@require_GET
@jwt_required
def shelf_list_view(request):
    progress_rows = list(
        ReadingProgress.objects.filter(user=request.api_user).order_by('-updated_at')
    )
    book_ids = [row.book_id for row in progress_rows]
    books = {
        dto['bookId']: dto
        for dto in serialize_books(
            Book.objects.select_related('genre').prefetch_related('story_tags').filter(pk__in=book_ids)
        )
    }
    payload = [
        {
            'book': books[row.book_id],
            'status': row.status,
            'currentPage': row.current_page,
            'furthestPage': row.furthest_page,
            'totalPages': row.total_pages,
            'currentChapter': row.current_chapter,
            'furthestChapter': row.furthest_chapter,
            'location': row.location,
            'finishedAt': row.finished_at.isoformat() if row.finished_at else None,
        }
        for row in progress_rows
        if row.book_id in books
    ]
    return JsonResponse(payload, safe=False)


@csrf_exempt
@require_http_methods(['PUT', 'DELETE'])
@jwt_required
def shelf_item_view(request, book_id):
    if request.method == 'DELETE':
        ReadingProgress.objects.filter(user=request.api_user, book_id=book_id).delete()
        return HttpResponse(status=204)

    book = Book.objects.filter(pk=book_id, is_active=True).first()
    if book is None:
        return HttpResponse(status=404)

    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    status_val = str(data.get('status', 'want'))
    if status_val not in ('want', 'reading', 'finished'):
        return api_error('Invalid reading status.', status=400)

    current_page = max(1, int(data.get('currentPage', 1)))
    total_pages = max(0, int(data.get('totalPages', 0)))
    current_chapter = max(0, int(data.get('currentChapter', 0)))
    location = data.get('location')

    if total_pages > 0 and current_page > total_pages:
        return api_error('Page exceeds the document length.', status=400)
    if book.chapter_count > 0 and current_chapter > book.chapter_count:
        return api_error('Chapter exceeds the book length.', status=400)

    with transaction.atomic():
        progress, _ = ReadingProgress.objects.get_or_create(
            user=request.api_user,
            book=book,
        )
        pages_read = 0 if status_val == 'want' else max(0, current_page - progress.furthest_page)
        progress.status = status_val
        progress.current_page = current_page
        progress.total_pages = total_pages
        progress.current_chapter = current_chapter
        progress.location = location[:2000] if isinstance(location, str) else None
        if status_val != 'want':
            progress.furthest_page = max(progress.furthest_page, current_page)
            progress.furthest_chapter = max(progress.furthest_chapter, current_chapter)
        if status_val == 'finished':
            progress.finished_at = progress.finished_at or timezone.now()
        else:
            progress.finished_at = None
        progress.save()

        if pages_read > 0:
            today = timezone.now().date()
            event, _ = ReadingEvent.objects.get_or_create(
                user=request.api_user,
                book=book,
                day=today,
                defaults={'pages_read': 0},
            )
            event.pages_read += min(pages_read, 1000)
            event.save(update_fields=['pages_read'])

    return HttpResponse(status=204)


@require_GET
@jwt_required
def reading_stats_view(request):
    user = request.api_user
    items = ReadingProgress.objects.filter(user=user)
    events = ReadingEvent.objects.filter(user=user)
    year_start = datetime(timezone.now().year, 1, 1, tzinfo=dt_timezone.utc)

    return JsonResponse(
        {
            'saved': items.count(),
            'reading': items.filter(status='reading').count(),
            'finished': items.filter(status='finished').count(),
            'finishedThisYear': items.filter(finished_at__gte=year_start).count(),
            'pagesRead': events.aggregate(total=Sum('pages_read'))['total'] or 0,
            'activeDays': events.values('day').distinct().count(),
            'journals': JournalEntry.objects.filter(user=user).count(),
        }
    )


@require_GET
@jwt_required
def bookmarks_list_view(request):
    book_id = request.GET.get('bookId')
    if not book_id or not book_id.isdigit():
        return JsonResponse([], safe=False)

    rows = (
        Bookmark.objects.filter(user=request.api_user, book_id=int(book_id))
        .order_by('page')
        .values('id', 'page', 'chapter', 'location', 'label')
    )
    return JsonResponse(list(rows), safe=False)


@csrf_exempt
@require_http_methods(['POST', 'DELETE'])
@jwt_required
def bookmark_detail_view(request, item_id):
    if request.method == 'DELETE':
        Bookmark.objects.filter(pk=item_id, user=request.api_user).delete()
        return HttpResponse(status=204)

    book = Book.objects.filter(pk=item_id, is_active=True).first()
    if book is None:
        return HttpResponse(status=404)

    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    label = str(data.get('label') or 'Bookmark').strip()[:100] or 'Bookmark'
    bookmark = Bookmark.objects.create(
        user=request.api_user,
        book=book,
        page=max(1, int(data.get('page', 1))),
        chapter=max(0, int(data.get('chapter', 0))),
        location=data.get('location')[:2000] if isinstance(data.get('location'), str) else None,
        label=label,
    )
    return JsonResponse({'id': bookmark.id})


@csrf_exempt
@require_http_methods(['GET', 'POST'])
@jwt_required
def notes_collection_view(request):
    user = request.api_user
    if request.method == 'GET':
        furthest_by_book = dict(
            ReadingProgress.objects.filter(user=user).values_list('book_id', 'furthest_page')
        )
        now = timezone.now()
        notes = MarginalNote.objects.select_related('book').filter(user=user).order_by('-created_at')
        payload = []
        for note in notes:
            if note.unlock_at and note.unlock_at > now:
                state = 'sealed'
            elif user.spoiler_shield and note.page > furthest_by_book.get(note.book_id, 0):
                state = 'spoiler'
            else:
                state = 'open'
            payload.append(
                {
                    'id': note.id,
                    'bookId': note.book_id,
                    'bookTitle': note.book.title,
                    'body': note.body if state == 'open' else None,
                    'page': note.page,
                    'unlockAt': note.unlock_at.isoformat() if note.unlock_at else None,
                    'createdAt': note.created_at.isoformat(),
                    'state': state,
                }
            )
        return JsonResponse(payload, safe=False)

    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    unlock_at = None
    if data.get('unlockAt'):
        try:
            raw = str(data['unlockAt']).replace('Z', '+00:00')
            unlock_at = datetime.fromisoformat(raw)
            if timezone.is_naive(unlock_at):
                unlock_at = unlock_at.replace(tzinfo=dt_timezone.utc)
        except ValueError:
            return api_error('Invalid unlockAt timestamp.', status=400)
        if unlock_at <= timezone.now():
            return api_error('Capsules must open in the future.', status=400)

    book = Book.objects.filter(pk=data.get('bookId'), is_active=True).first()
    if book is None:
        return HttpResponse(status=404)

    body = str(data.get('body', '')).strip()
    if not body:
        return api_error('Note body is required.', status=400)

    note = MarginalNote.objects.create(
        user=user,
        book=book,
        body=body[:3000],
        page=max(1, int(data.get('page', 1))),
        unlock_at=unlock_at,
    )
    return JsonResponse({'id': note.id})


@csrf_exempt
@require_http_methods(['DELETE'])
@jwt_required
def note_delete_view(request, note_id):
    MarginalNote.objects.filter(pk=note_id, user=request.api_user).delete()
    return HttpResponse(status=204)


@require_GET
@jwt_required
def journals_list_view(request):
    try:
        page = max(1, int(request.GET.get('page', 1)))
    except ValueError:
        page = 1
    offset = (page - 1) * 20
    rows = JournalEntry.objects.filter(user=request.api_user).order_by('-created_at')[offset : offset + 20]
    return JsonResponse(
        [
            {
                'id': j.id,
                'content': j.content,
                'extractedMood': j.extracted_mood,
                'recommendationSummary': j.recommendation_summary,
                'createdAt': j.created_at.isoformat(),
            }
            for j in rows
        ],
        safe=False,
    )


@csrf_exempt
@require_http_methods(['DELETE'])
@jwt_required
def journal_delete_view(request, journal_id):
    JournalEntry.objects.filter(pk=journal_id, user=request.api_user).delete()
    return HttpResponse(status=204)


@csrf_exempt
@require_http_methods(['GET', 'POST'])
@jwt_required
def highlights_collection_view(request):
    user = request.api_user
    if request.method == 'GET':
        doc_key = request.GET.get('documentKey', '')
        version = request.GET.get('contentVersion', '')
        if not doc_key or not re.fullmatch(r'^[a-f0-9]{64}$', version):
            return api_error('Invalid highlight query.', status=400)
        rows = (
            Highlight.objects.filter(user=user, document_key=doc_key, content_version=version)
            .order_by('page', 'start')
            .values('id', 'page', 'start', 'end', 'quote')[:1000]
        )
        return JsonResponse(list(rows), safe=False)

    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    doc_key = str(data.get('documentKey', ''))
    version = str(data.get('contentVersion', ''))
    quote = str(data.get('quote', ''))
    start = int(data.get('start', 0))
    end = int(data.get('end', 0))
    page = int(data.get('page', 1))

    if not re.fullmatch(r'^(book:[1-9][0-9]*|gutenberg:[1-9][0-9]*|sample)$', doc_key):
        return api_error('Invalid document key.', status=400)
    if not re.fullmatch(r'^[a-f0-9]{64}$', version):
        return api_error('Invalid content version.', status=400)
    if end <= start or (end - start) != len(quote):
        return api_error('The selected passage is invalid.', status=400)

    if doc_key.startswith('book:'):
        book_id = int(doc_key[5:])
        if not Book.objects.filter(pk=book_id, is_active=True).exists():
            return HttpResponse(status=404)

    existing_qs = Highlight.objects.filter(user=user, document_key=doc_key, content_version=version)
    if existing_qs.count() >= 1000:
        return api_error('This edition has reached its highlight limit.', status=400)

    existing = existing_qs.filter(page=page, start=start, end=end).first()
    if existing:
        return JsonResponse(
            {'id': existing.id, 'page': existing.page, 'start': existing.start, 'end': existing.end, 'quote': existing.quote}
        )

    created = Highlight.objects.create(
        user=user,
        document_key=doc_key,
        content_version=version,
        page=page,
        start=start,
        end=end,
        quote=quote[:2000],
    )
    return JsonResponse(
        {'id': created.id, 'page': created.page, 'start': created.start, 'end': created.end, 'quote': created.quote}
    )


@csrf_exempt
@require_http_methods(['DELETE'])
@jwt_required
def highlight_delete_view(request, highlight_id):
    deleted, _ = Highlight.objects.filter(pk=highlight_id, user=request.api_user).delete()
    return HttpResponse(status=204 if deleted else 404)
