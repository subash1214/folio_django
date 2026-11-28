from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase

from folio.api_utils import create_access_token

from .models import Book, Genre
from .views import match_moods

User = get_user_model()


class CatalogUnitTests(TestCase):
    def test_book_can_read_property_and_mood_matching(self):
        genre = Genre.objects.create(name='Literary Fiction', description='Lit')
        free_book = Book.objects.create(
            title='Sample',
            author='Author',
            description='A cozy heartwarming adventure of friendship and hope.',
            genre=genre,
            is_free=True,
            is_active=True,
            file_format='txt',
            file_path='bundled/library-at-the-end.txt',
            license='CC0-1.0',
        )
        self.assertTrue(free_book.can_read)
        moods = match_moods(free_book.description)
        self.assertIn('cozy', moods)
        self.assertIn('adventurous', moods)


class CatalogIntegrationTests(TestCase):
    def setUp(self):
        call_command('seed_books')
        self.admin = User.objects.create_user(
            username='admin@folio.test',
            email='admin@folio.test',
            password='AdminPassword123!',
            display_name='Admin',
            is_staff=True,
        )
        self.admin_token = create_access_token(self.admin)

    def test_seed_books_is_idempotent_and_home_returns_catalog(self):
        first_count = Book.objects.count()
        call_command('seed_books')
        self.assertEqual(Book.objects.count(), first_count)

        home = self.client.get('/api/home')
        self.assertEqual(home.status_code, 200)
        data = home.json()
        self.assertTrue(len(data['featuredBooks']) > 0)
        self.assertTrue(len(data['genres']) >= 9)

    def test_books_search_filter_and_bundled_read(self):
        resp = self.client.get('/api/books', {'search': 'Hail Mary'})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()['totalItems'], 1)
        self.assertEqual(resp.json()['items'][0]['title'], 'Project Hail Mary')

        free_book = Book.objects.get(title='The Library at the End of the Lane')
        read_resp = self.client.get(f'/api/books/{free_book.id}/read')
        self.assertEqual(read_resp.status_code, 200)
        self.assertIn('nosniff', read_resp['X-Content-Type-Options'])

    def test_admin_create_update_and_hide_book(self):
        created = self.client.post(
            '/api/books',
            data={
                'title': 'Clean Architecture Notes',
                'author': 'Test Author',
                'description': 'A practical engineering guide.',
                'genreType': 5,
                'publishedDate': '2026-01-01',
                'isFree': False,
                'isActive': True,
                'storyStructureTags': ['Slow Burn'],
            },
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {self.admin_token}',
        )
        self.assertEqual(created.status_code, 201)
        book_id = created.json()['bookId']

        updated = self.client.put(
            f'/api/books/{book_id}',
            data={
                'title': 'Clean Architecture Revised',
                'author': 'Test Author',
                'description': 'Updated description.',
                'genreType': 5,
                'publishedDate': '2026-01-01',
                'isFree': False,
                'isActive': True,
                'storyStructureTags': ["Hero's Journey"],
            },
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {self.admin_token}',
        )
        self.assertEqual(updated.status_code, 204)

        hidden = self.client.delete(
            f'/api/books/{book_id}',
            HTTP_AUTHORIZATION=f'Bearer {self.admin_token}',
        )
        self.assertEqual(hidden.status_code, 204)
        self.assertEqual(self.client.get(f'/api/books/{book_id}').status_code, 404)

    def test_free_books_endpoints(self):
        moods = self.client.get('/api/free-books/moods')
        self.assertEqual(moods.status_code, 200)
        self.assertTrue(len(moods.json()) >= 5)

        free_list = self.client.get('/api/free-books', {'readableOnly': 'true'})
        self.assertEqual(free_list.status_code, 200)
        self.assertIn('items', free_list.json())
