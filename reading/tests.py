from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from catalog.models import Book
from folio.api_utils import create_access_token

User = get_user_model()


class ReadingIntegrationTests(TestCase):
    def setUp(self):
        call_command('seed_books')
        self.user = User.objects.create_user(
            username='reader@folio.test',
            email='reader@folio.test',
            password='ReaderPassword123!',
            display_name='Reader',
        )
        self.token = create_access_token(self.user)
        self.auth = {'HTTP_AUTHORIZATION': f'Bearer {self.token}'}
        self.book = Book.objects.get(title='The Library at the End of the Lane')

    def test_shelf_progress_stats_and_bookmarks(self):
        put_resp = self.client.put(
            f'/api/me/shelf/{self.book.id}',
            data={'status': 'reading', 'currentPage': 12, 'totalPages': 50, 'currentChapter': 2},
            content_type='application/json',
            **self.auth,
        )
        self.assertEqual(put_resp.status_code, 204)

        shelf = self.client.get('/api/me/shelf', **self.auth)
        self.assertEqual(shelf.status_code, 200)
        self.assertEqual(len(shelf.json()), 1)
        self.assertEqual(shelf.json()[0]['furthestPage'], 12)

        stats = self.client.get('/api/me/stats', **self.auth)
        self.assertEqual(stats.status_code, 200)
        self.assertEqual(stats.json()['reading'], 1)
        self.assertEqual(stats.json()['pagesRead'], 12)

        bm = self.client.post(
            f'/api/me/bookmarks/{self.book.id}',
            data={'page': 12, 'chapter': 2, 'label': 'Lantern clue'},
            content_type='application/json',
            **self.auth,
        )
        self.assertEqual(bm.status_code, 200)
        bm_id = bm.json()['id']

        listed = self.client.get('/api/me/bookmarks', {'bookId': self.book.id}, **self.auth)
        self.assertEqual(len(listed.json()), 1)

        deleted = self.client.delete(f'/api/me/bookmarks/{bm_id}', **self.auth)
        self.assertEqual(deleted.status_code, 204)

    def test_marginal_notes_spoiler_and_time_capsule_states(self):
        self.client.put(
            f'/api/me/shelf/{self.book.id}',
            data={'status': 'reading', 'currentPage': 5, 'totalPages': 50, 'currentChapter': 1},
            content_type='application/json',
            **self.auth,
        )

        # Open note at page 3
        self.client.post(
            '/api/me/notes',
            data={'bookId': self.book.id, 'body': 'Great opening', 'page': 3},
            content_type='application/json',
            **self.auth,
        )
        # Spoiler note beyond furthestPage=5
        self.client.post(
            '/api/me/notes',
            data={'bookId': self.book.id, 'body': 'Ending twist', 'page': 25},
            content_type='application/json',
            **self.auth,
        )
        # Future time capsule note
        future = (timezone.now() + timedelta(days=7)).isoformat()
        self.client.post(
            '/api/me/notes',
            data={'bookId': self.book.id, 'body': 'Future note', 'page': 2, 'unlockAt': future},
            content_type='application/json',
            **self.auth,
        )

        notes = self.client.get('/api/me/notes', **self.auth).json()
        states = {n['state']: n for n in notes}
        self.assertEqual(states['open']['body'], 'Great opening')
        self.assertIsNone(states['spoiler']['body'])
        self.assertIsNone(states['sealed']['body'])

    def test_highlights_crud(self):
        version = 'a' * 64
        created = self.client.post(
            '/api/me/highlights',
            data={
                'documentKey': f'book:{self.book.id}',
                'contentVersion': version,
                'page': 1,
                'start': 0,
                'end': 11,
                'quote': 'Hello world',
            },
            content_type='application/json',
            **self.auth,
        )
        self.assertEqual(created.status_code, 200)
        hl_id = created.json()['id']

        listed = self.client.get(
            '/api/me/highlights',
            {'documentKey': f'book:{self.book.id}', 'contentVersion': version},
            **self.auth,
        )
        self.assertEqual(len(listed.json()), 1)

        deleted = self.client.delete(f'/api/me/highlights/{hl_id}', **self.auth)
        self.assertEqual(deleted.status_code, 204)
