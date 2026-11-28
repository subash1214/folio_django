from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase

from catalog.models import Book
from folio.api_utils import create_access_token

User = get_user_model()


class AdministrationIntegrationTests(TestCase):
    def setUp(self):
        call_command('seed_books')
        self.admin = User.objects.create_user(
            username='admin@folio.test',
            email='admin@folio.test',
            password='AdminPassword123!',
            display_name='Chief Admin',
            is_staff=True,
        )
        self.reader = User.objects.create_user(
            username='user@folio.test',
            email='user@folio.test',
            password='ReaderPassword123!',
            display_name='Regular Reader',
        )
        self.admin_token = create_access_token(self.admin)
        self.reader_token = create_access_token(self.reader)

    def test_health_status_and_admin_guards(self):
        self.assertEqual(self.client.get('/health').status_code, 200)
        status_resp = self.client.get('/api/status')
        self.assertEqual(status_resp.status_code, 200)
        self.assertTrue(status_resp.json()['databaseReady'])

        forbidden = self.client.get(
            '/api/admin/overview',
            HTTP_AUTHORIZATION=f'Bearer {self.reader_token}',
        )
        self.assertEqual(forbidden.status_code, 403)

        overview = self.client.get(
            '/api/admin/overview',
            HTTP_AUTHORIZATION=f'Bearer {self.admin_token}',
        )
        self.assertEqual(overview.status_code, 200)
        self.assertGreaterEqual(overview.json()['totalBooks'], 7)

    def test_role_management_and_session_revocation(self):
        self_demote = self.client.put(
            f'/api/admin/users/{self.admin.id}/roles',
            data={'isAdmin': False},
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {self.admin_token}',
        )
        self.assertEqual(self_demote.status_code, 400)

        grant = self.client.put(
            f'/api/admin/users/{self.reader.id}/roles',
            data={'isAdmin': True},
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {self.admin_token}',
        )
        self.assertEqual(grant.status_code, 200)
        self.reader.refresh_from_db()
        self.assertTrue(self.reader.is_staff)

        revoke = self.client.post(
            f'/api/admin/users/{self.reader.id}/revoke-sessions',
            HTTP_AUTHORIZATION=f'Bearer {self.admin_token}',
        )
        self.assertEqual(revoke.status_code, 200)
        stale_me = self.client.get(
            '/api/auth/me',
            HTTP_AUTHORIZATION=f'Bearer {self.reader_token}',
        )
        self.assertEqual(stale_me.status_code, 401)

        audit = self.client.get(
            '/api/admin/audit',
            HTTP_AUTHORIZATION=f'Bearer {self.admin_token}',
        )
        self.assertEqual(audit.status_code, 200)
        self.assertGreaterEqual(audit.json()['totalItems'], 2)


class FolioEndToEndFunctionalTests(TestCase):
    def setUp(self):
        call_command('seed_books')

    def test_full_reader_and_spa_journey(self):
        # Verify React SPA entrypoint & assets
        spa = self.client.get('/')
        self.assertEqual(spa.status_code, 200)
        self.assertIn(b'<div id="root"></div>', spa.content)

        # Reader registers
        reg = self.client.post(
            '/api/auth/register',
            data={
                'email': 'sita@folio.test',
                'displayName': 'Sita',
                'password': 'StrongPassword123!',
            },
            content_type='application/json',
        )
        self.assertEqual(reg.status_code, 200)
        token = reg.json()['accessToken']
        auth = {'HTTP_AUTHORIZATION': f'Bearer {token}'}

        # Save onboarding preferences
        book = Book.objects.get(title='Project Hail Mary')
        pref = self.client.put(
            '/api/me/preferences',
            data={'genreIds': [book.genre_id], 'authors': [book.author], 'bookIds': [book.id]},
            content_type='application/json',
            **auth,
        )
        self.assertEqual(pref.status_code, 204)

        # Personalized recommendations now use onboarding preferences
        for_you = self.client.get('/api/recommendations/for-you', **auth)
        self.assertEqual(for_you.status_code, 200)
        self.assertEqual(for_you.json()['method'], 'onboarding-content')

        # Add book to shelf and finish it
        self.client.put(
            f'/api/me/shelf/{book.id}',
            data={'status': 'finished', 'currentPage': 300, 'totalPages': 300, 'currentChapter': 20},
            content_type='application/json',
            **auth,
        )
        stats = self.client.get('/api/me/stats', **auth).json()
        self.assertEqual(stats['finished'], 1)
        self.assertEqual(stats['pagesRead'], 300)

        # Leave a review
        rev = self.client.post(
            f'/api/books/{book.id}/reviews',
            data={'rating': 5, 'comment': 'Loved the science puzzles!', 'hasSpoilers': False},
            content_type='application/json',
            **auth,
        )
        self.assertEqual(rev.status_code, 200)
