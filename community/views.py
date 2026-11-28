import hashlib
import math
import re
from datetime import timedelta

from django.db import transaction
from django.db.models import Avg, Count, Q, Sum
from django.http import HttpResponse, JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from accounts.models import ReadingPreferences
from administration.models import record_audit
from catalog.models import Book, NARRATIVE_TAGS
from catalog.serializers import serialize_books
from catalog.views import MOOD_RULES, match_moods
from folio.api_utils import admin_required, api_error, json_body, jwt_optional, jwt_required
from reading.models import JournalEntry, ReadingEvent, ReadingProgress

from .models import Review, ReviewFlag, ReviewVote


def _hide_spoiler(shield, has_spoilers, spoiler_chapter, furthest_chapter):
    return bool(
        shield
        and has_spoilers
        and (spoiler_chapter is None or spoiler_chapter > furthest_chapter)
    )


@csrf_exempt
@require_http_methods(['GET', 'POST'])
@jwt_optional
def book_reviews_view(request, book_id):
    if request.method == 'POST':
        return _save_review(request, book_id)

    if not Book.objects.filter(pk=book_id, is_active=True).exists():
        return HttpResponse(status=404)

    user = request.api_user
    reveal = request.GET.get('reveal', '').lower() == 'true'
    try:
        page = max(1, int(request.GET.get('page', 1)))
    except ValueError:
        page = 1

    furthest_chapter = 0
    if user:
        prog = ReadingProgress.objects.filter(book_id=book_id, user=user).first()
        if prog:
            furthest_chapter = prog.furthest_chapter

    qs = Review.objects.select_related('user').filter(book_id=book_id, moderation_status='Visible')
    total = qs.count()
    offset = (page - 1) * 10
    rows = list(qs.order_by('-created_at')[offset : offset + 10])

    review_ids = [r.id for r in rows]
    scores = {
        row['review_id']: row['total'] or 0
        for row in ReviewVote.objects.filter(review_id__in=review_ids)
        .values('review_id')
        .annotate(total=Sum('value'))
    }
    my_votes = {}
    if user and review_ids:
        my_votes = dict(
            ReviewVote.objects.filter(review_id__in=review_ids, user=user).values_list('review_id', 'value')
        )

    items = []
    for rev in rows:
        hidden = (not reveal) and _hide_spoiler(
            user.spoiler_shield if user else True,
            rev.has_spoilers,
            rev.spoiler_chapter,
            furthest_chapter,
        )
        items.append(
            {
                'id': rev.id,
                'rating': rev.stars,
                'comment': None if hidden else rev.comment,
                'hasSpoilers': rev.has_spoilers,
                'spoilerChapter': rev.spoiler_chapter,
                'createdAt': rev.created_at.isoformat(),
                'author': rev.user.display_name,
                'score': scores.get(rev.id, 0),
                'myVote': my_votes.get(rev.id, 0),
                'hidden': hidden,
                'isOwn': bool(user and rev.user_id == user.id),
            }
        )

    return JsonResponse(
        {
            'items': items,
            'totalItems': total,
            'totalPages': math.ceil(total / 10) if total else 0,
            'page': page,
        }
    )


@jwt_required
def _save_review(request, book_id):
    book = Book.objects.filter(pk=book_id, is_active=True).first()
    if book is None:
        return HttpResponse(status=404)

    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    try:
        rating = int(data.get('rating', 0))
    except (TypeError, ValueError):
        return api_error('Rating must be between 1 and 5.', status=400)
    if not (1 <= rating <= 5):
        return api_error('Rating must be between 1 and 5.', status=400)

    comment = str(data.get('comment', '')).strip()
    if len(comment) < 5 or len(comment) > 5000:
        return api_error('Review comment must be between 5 and 5000 characters.', status=400)

    spoiler_chapter = data.get('spoilerChapter')
    if spoiler_chapter is not None:
        try:
            spoiler_chapter = int(spoiler_chapter)
        except (TypeError, ValueError):
            return api_error('Invalid spoiler chapter.', status=400)
        if spoiler_chapter < 1 or (book.chapter_count > 0 and spoiler_chapter > book.chapter_count):
            return api_error('Spoiler chapter exceeds the book length.', status=400)

    has_spoilers = bool(data.get('hasSpoilers', False)) or spoiler_chapter is not None
    review, _ = Review.objects.update_or_create(
        book=book,
        user=request.api_user,
        defaults={
            'stars': rating,
            'comment': comment,
            'has_spoilers': has_spoilers,
            'spoiler_chapter': spoiler_chapter,
        },
    )
    return JsonResponse({'id': review.id})


@csrf_exempt
@require_http_methods(['DELETE'])
@jwt_required
def review_delete_view(request, review_id):
    deleted, _ = Review.objects.filter(pk=review_id, user=request.api_user).delete()
    return HttpResponse(status=204 if deleted else 404)


@csrf_exempt
@require_http_methods(['PUT'])
@jwt_required
def review_vote_view(request, review_id):
    review = Review.objects.filter(pk=review_id, moderation_status='Visible').first()
    if review is None:
        return HttpResponse(status=404)
    if review.user_id == request.api_user.id:
        return api_error('You cannot vote on your own review.', status=400)

    try:
        data = json_body(request)
        val = int(data.get('value', 0))
    except (ValueError, TypeError):
        return api_error('Invalid vote value.', status=400)
    if val not in (-1, 0, 1):
        return api_error('Vote must be -1, 0, or 1.', status=400)

    if val == 0:
        ReviewVote.objects.filter(review=review, user=request.api_user).delete()
    else:
        ReviewVote.objects.update_or_create(
            review=review,
            user=request.api_user,
            defaults={'value': val},
        )
    return HttpResponse(status=204)


@csrf_exempt
@require_POST
@jwt_required
def review_flag_view(request, review_id):
    review = Review.objects.filter(pk=review_id, moderation_status='Visible').first()
    if review is None:
        return HttpResponse(status=404)

    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    reason = str(data.get('reason', '')).strip()
    if len(reason) < 3 or len(reason) > 500:
        return api_error('Please provide a reason (at least 3 characters).', status=400)

    ReviewFlag.objects.get_or_create(
        review=review,
        user=request.api_user,
        defaults={'reason': reason},
    )
    return JsonResponse({'message': 'Thanks. An administrator will review your report.'})


@require_GET
@admin_required
def admin_reviews_queue_view(request):
    try:
        page = max(1, int(request.GET.get('page', 1)))
    except ValueError:
        page = 1
    offset = (page - 1) * 20

    flagged = (
        Review.objects.select_related('book')
        .prefetch_related('flags')
        .filter(flags__resolved=False)
        .distinct()
        .order_by('created_at')[offset : offset + 20]
    )

    payload = [
        {
            'id': r.id,
            'bookTitle': r.book.title,
            'comment': r.comment,
            'rating': r.stars,
            'moderationStatus': r.moderation_status,
            'createdAt': r.created_at.isoformat(),
            'flags': [
                {'id': f.id, 'reason': f.reason, 'createdAt': f.created_at.isoformat()}
                for f in r.flags.all()
                if not f.resolved
            ],
        }
        for r in flagged
    ]
    return JsonResponse(payload, safe=False)


@csrf_exempt
@require_http_methods(['PUT'])
@admin_required
def admin_moderate_review_view(request, review_id):
    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    status_val = str(data.get('status', ''))
    reason = str(data.get('reason') or '').strip()
    if status_val not in ('Visible', 'Hidden', 'Removed'):
        return api_error('Invalid moderation status.', status=400)
    if status_val != 'Visible' and not reason:
        return api_error('A reason is required to hide or remove a review.', status=400)

    review = Review.objects.filter(pk=review_id).first()
    if review is None:
        return HttpResponse(status=404)

    with transaction.atomic():
        review.moderation_status = status_val
        review.save(update_fields=['moderation_status'])
        ReviewFlag.objects.filter(review=review, resolved=False).update(resolved=True)
        record_audit(
            request,
            request.api_user,
            'review.moderate',
            'review',
            review.id,
            'Moderated review.',
            {'status': status_val, 'reason': reason},
        )
    return HttpResponse(status=204)


@require_GET
def recommendation_tags_view(request):
    return JsonResponse(NARRATIVE_TAGS, safe=False)


@require_GET
def recommendation_structure_view(request):
    mood = request.GET.get('mood', '').strip()
    if mood and not any(r['id'] == mood for r in MOOD_RULES):
        return api_error('Choose a supported reading mood.', status=400)

    tags_raw = request.GET.get('tags', '')
    selected_tags = list(dict.fromkeys(t.strip() for t in tags_raw.split(',') if t.strip()))
    if any(t not in NARRATIVE_TAGS for t in selected_tags):
        return api_error('Unknown story structure tag.', status=400)

    search = request.GET.get('search', '').strip()
    try:
        page = max(1, int(request.GET.get('page', 1)))
    except ValueError:
        page = 1

    qs = (
        Book.objects.select_related('genre')
        .prefetch_related('story_tags')
        .filter(
            is_active=True,
            is_free=True,
            file_format='txt',
            file_path__isnull=False,
            license__isnull=False,
        )
        .exclude(file_path='')
        .exclude(license='')
    )
    for tag in selected_tags:
        qs = qs.filter(story_tags__name=tag)
    if search:
        qs = qs.filter(Q(title__icontains=search) | Q(author__icontains=search))

    books = list(qs.distinct().order_by('-seed_average_rating', 'id'))
    if mood:
        books = [b for b in books if mood in match_moods(b.description)]

    total = len(books)
    offset = (page - 1) * 12
    return JsonResponse(
        {
            'items': serialize_books(books[offset : offset + 12]),
            'totalItems': total,
            'totalPages': math.ceil(total / 12) if total else 0,
            'page': page,
        }
    )


@require_GET
def recommendation_trending_view(request):
    period = request.GET.get('period', 'week')
    if period not in ('week', 'month'):
        return api_error('Use week or month.', status=400)

    since = timezone.now().date() - timedelta(days=7 if period == 'week' else 30)
    qs = Book.objects.select_related('genre').prefetch_related('story_tags').filter(is_active=True)
    genre_id = request.GET.get('genre')
    if genre_id and genre_id.isdigit():
        qs = qs.filter(genre_id=int(genre_id))
    if request.GET.get('readableOnly', '').lower() == 'true':
        qs = qs.filter(is_free=True, file_format='txt').exclude(file_path='').exclude(license='')

    books = list(qs)
    dtos = {dto['bookId']: dto for dto in serialize_books(books)}

    ranked = []
    for book in books:
        events = ReadingEvent.objects.filter(book=book, day__gte=since)
        readers = events.values('user_id').distinct().count()
        pages = events.aggregate(total=Sum('pages_read'))['total'] or 0
        recent_reviews = Review.objects.filter(
            book=book, created_at__gte=timezone.now() - timedelta(days=7 if period == 'week' else 30), moderation_status='Visible'
        ).count()
        rating = dtos[book.id]['averageRating']
        score = readers * 3 + math.log2(1 + pages) + recent_reviews * 2 + rating
        ranked.append((score, book.id, readers, pages, recent_reviews))

    ranked.sort(key=lambda r: (-r[0], r[1]))
    items = [
        {
            'rank': idx + 1,
            'book': dtos[book_id],
            'readers': readers,
            'pages': pages,
            'reviews': reviews,
            'score': round(score, 2),
        }
        for idx, (score, book_id, readers, pages, reviews) in enumerate(ranked[:12])
    ]

    return JsonResponse(
        {
            'period': period,
            'since': since.isoformat(),
            'formula': '3 x unique readers + log2(1 + new pages) + 2 x new reviews + rating',
            'items': items,
        }
    )


@require_GET
@jwt_required
def recommendation_for_you_view(request):
    user = request.api_user
    readable_only = request.GET.get('readableOnly', '').lower() == 'true'

    prefs = ReadingPreferences.objects.filter(user=user).first()
    pref_genres = set(prefs.genre_ids) if prefs else set()
    pref_authors = {a.lower() for a in (prefs.authors if prefs else [])}
    pref_books = set(prefs.book_ids) if prefs else set()

    liked = set(
        Review.objects.filter(user=user, stars__gte=4, moderation_status='Visible').values_list('book_id', flat=True)
    )
    disliked = set(
        Review.objects.filter(user=user, stars__lte=2, moderation_status='Visible').values_list('book_id', flat=True)
    )
    read = set(
        ReadingProgress.objects.filter(user=user).exclude(status='want').values_list('book_id', flat=True)
    )
    ref_ids = (pref_books | liked | read) - disliked
    ref_books = Book.objects.prefetch_related('story_tags').filter(is_active=True, pk__in=ref_ids)
    for b in ref_books:
        if b.genre_id != 9:
            pref_genres.add(b.genre_id)
        pref_authors.add(b.author.lower())
    ref_tags = {t.name for b in ref_books for t in b.story_tags.all()}

    excluded = read | liked | disliked
    candidates_qs = (
        Book.objects.select_related('genre')
        .prefetch_related('story_tags')
        .filter(is_active=True)
        .exclude(pk__in=excluded)
    )
    if readable_only:
        candidates_qs = candidates_qs.filter(is_free=True, file_format='txt').exclude(file_path='').exclude(license='')

    candidates = list(candidates_qs)
    dtos = {dto['bookId']: dto for dto in serialize_books(candidates)}

    since = timezone.now().date() - timedelta(days=30)
    scored = []
    for book in candidates:
        matching_tags = sum(1 for t in book.story_tags.all() if t.name in ref_tags)
        content_score = (
            (2.0 if book.genre_id in pref_genres else 0.0)
            + (3.0 if book.author.lower() in pref_authors else 0.0)
            + min(matching_tags, 3) * 0.5
        )
        readers = ReadingEvent.objects.filter(book=book, day__gte=since).values('user_id').distinct().count()
        rev_agg = Review.objects.filter(book=book, moderation_status='Visible').aggregate(
            cnt=Count('id'), avg=Avg('stars')
        )
        rev_cnt = rev_agg['cnt'] or 0
        rev_avg = float(rev_agg['avg'] or 0)
        community_score = (
            math.log2(1 + readers)
            + math.log2(1 + rev_cnt)
            + (((rev_cnt * rev_avg + 15.0) / (rev_cnt + 5) / 5.0) if rev_cnt > 0 else 0.0)
        )
        scored.append((content_score, community_score, book.title.lower(), book.id))

    scored.sort(key=lambda r: (-r[0], -r[1], r[2], r[3]))
    limit = 24 if readable_only else 12
    top = scored[:limit]

    matches = sum(1 for c, _, _, _ in top if c > 0)
    warm = bool(liked or read)
    has_community = any(comm > 0 for _, comm, _, _ in top)
    if matches > 0:
        method = 'preferences-and-history' if warm else 'onboarding-content'
        basis = (
            'Based on your preferences and books you have read or rated highly.'
            if warm
            else 'Based on the genres, authors, and books you chose.'
        )
        if matches < len(top):
            basis += ' Additional catalog suggestions fill the remaining places.'
    elif has_community:
        method = 'community-fallback'
        basis = 'No preference matches yet. Explore books with actual reader activity and visible reviews.'
    else:
        method = 'catalog-exploration'
        basis = 'There is not enough matching preference or community activity yet. These are catalog suggestions to explore.'

    reasons = {
        str(book_id): (
            'Matches your reading interests'
            if c > 0
            else 'Reader activity and reviews'
            if comm > 0
            else 'Explore the catalog'
        )
        for c, comm, _, book_id in top
    }

    return JsonResponse(
        {
            'method': method,
            'basis': basis,
            'matchedCount': matches,
            'items': [dtos[book_id] for _, _, _, book_id in top],
            'reasons': reasons,
        }
    )


@csrf_exempt
@require_POST
@jwt_required
def ai_detective_view(request):
    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    scene = str(data.get('scene', '')).strip()
    if len(scene) < 5:
        return api_error('Please add a few specific scene details.', status=400)
    limit = min(12, max(1, int(data.get('limit', 5))))

    tokens = [w for w in re.findall(r'[a-zA-Z]{3,}', scene.lower())]
    books = list(Book.objects.select_related('genre').prefetch_related('story_tags').filter(is_active=True))
    dtos = {dto['bookId']: dto for dto in serialize_books(books)}

    scored = []
    for book in books:
        haystack = f'{book.title} {book.author} {book.description} {book.genre.name}'.lower()
        hits = sum(1 for tok in tokens if tok in haystack)
        if hits > 0:
            scored.append((hits / max(len(tokens), 1), book))

    scored.sort(key=lambda r: (-r[0], r[1].id))
    index_version = hashlib.sha256(b'folio-django-catalog-v1').hexdigest()
    items = []
    for score, book in scored[:limit]:
        items.append(
            {
                'book': dtos[book.id],
                'relevance': 'Possible match',
                'reasons': ['Keywords from your clue matched the catalog summary.'],
                'evidence': {
                    'text': book.description or book.title,
                    'sourceUrl': None,
                    'sourceType': 'catalog_description',
                    'generatedSummary': False,
                    'chapter': None,
                    'limitation': 'Evidence is limited to this catalog description.',
                },
                'readPath': f'/read/{book.id}' if book.can_read else None,
                'score': round(score, 4),
            }
        )

    return JsonResponse(
        {
            'method': 'catalog-keyword-match',
            'indexVersion': index_version,
            'status': 'possible' if items else 'insufficient_evidence',
            'confidenceNotice': 'These are possible matches from this collection, not certain identifications.',
            'message': (
                'Compare the source evidence with what you remember.'
                if items
                else "I couldn't identify a reliable match from this description in the indexed collection."
            ),
            'followUp': (
                'Do you remember a character name, distinctive object, or genre?'
                if not items
                else None
            ),
            'items': items,
        }
    )


@csrf_exempt
@require_POST
@jwt_required
def ai_mood_recommend_view(request):
    try:
        data = json_body(request)
    except ValueError as exc:
        return api_error(str(exc), status=400)

    journal = str(data.get('journal', '')).strip()
    desired = str(data.get('desiredExperience', 'auto')).strip()
    if len(journal) < 5 or desired not in ('auto', 'comfort', 'catharsis', 'excitement', 'reflection', 'wonder'):
        return api_error('Describe your mood and choose a supported reading experience.', status=400)

    save_entry = bool(data.get('save', False))
    limit = min(12, max(1, int(data.get('limit', 6))))

    experience_mood_map = {
        'comfort': ['cozy', 'hopeful'],
        'catharsis': ['melancholic', 'romantic'],
        'excitement': ['adventurous', 'suspenseful'],
        'reflection': ['reflective', 'hopeful'],
        'wonder': ['adventurous', 'cozy'],
    }
    inferred = desired == 'auto'
    resolved_exp = desired
    if inferred:
        lower = journal.lower()
        if any(w in lower for w in ('sad', 'tired', 'anxious', 'comfort', 'lonely')):
            resolved_exp = 'comfort'
        elif any(w in lower for w in ('thrill', 'bored', 'exciting', 'adventure', 'mystery')):
            resolved_exp = 'excitement'
        elif any(w in lower for w in ('think', 'life', 'meaning', 'reflect')):
            resolved_exp = 'reflection'
        else:
            resolved_exp = 'wonder'

    target_moods = set(experience_mood_map.get(resolved_exp, ['cozy', 'hopeful']))
    books = list(Book.objects.select_related('genre').prefetch_related('story_tags').filter(is_active=True))
    dtos = {dto['bookId']: dto for dto in serialize_books(books)}

    ranked = []
    for book in books:
        mood_hits = len(target_moods.intersection(match_moods(book.description)))
        score = mood_hits * 0.4 + float(dtos[book.id]['averageRating']) * 0.1
        ranked.append((score, mood_hits, book))

    ranked.sort(key=lambda r: (-r[0], r[2].id))
    index_version = hashlib.sha256(b'folio-django-catalog-v1').hexdigest()
    items = [
        {
            'book': dtos[book.id],
            'relevance': 'Reading suggestion',
            'reasons': [f'Matched your requested reading experience: {resolved_exp}.'],
            'evidence': {
                'text': book.description or book.title,
                'sourceUrl': None,
                'sourceType': 'catalog_description',
                'generatedSummary': False,
                'chapter': None,
                'limitation': 'Suggestions are based on catalog descriptions.',
            },
            'readPath': f'/read/{book.id}' if book.can_read else None,
            'score': round(score, 4),
        }
        for score, _, book in ranked[:limit]
    ]

    summary = f'Stories to explore for {resolved_exp}. Compare the descriptions to find what feels right for you.'
    saved = bool(save_entry and items)
    if saved:
        JournalEntry.objects.create(
            user=request.api_user,
            content=journal[:5000],
            extracted_mood=resolved_exp,
            recommendation_summary=summary,
        )

    return JsonResponse(
        {
            'mood': resolved_exp,
            'keywords': list(target_moods),
            'summary': summary,
            'saved': saved,
            'desiredExperience': resolved_exp,
            'inferredExperience': inferred,
            'status': 'matched' if items else 'insufficient_evidence',
            'indexVersion': index_version,
            'method': 'mood-catalog-matching',
            'limitation': 'Profiles describe available catalog summaries.',
            'items': items,
        }
    )


@csrf_exempt
@require_POST
@jwt_required
def ai_feedback_view(request):
    return HttpResponse(status=204)
