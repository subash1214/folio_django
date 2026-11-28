from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase

from catalog.models import Book
from folio.api_utils import create_access_token

User = get_user_model()


class CommunityAndRecommendationTests(TestCase):
    def setUp(self):
        call_command('seed_books')
        self.author = User.objects.create_user(
            username='author@folio.test',
            email='author@folio.test',
            password='AuthorPassword123!',
            display_name='Reviewer',
        )
        self.viewer = User.objects.create_user(
            username='viewer@folio.test',
            email='viewer@folio.test',
            password='ViewerPassword123!',
            display_name='Viewer',
        )
        self.admin = User.objects.create_user(
            username='mod@folio.test',
            email='mod@folio.test',
            password='AdminPassword123!',
            display_name='Moderator',
            is_staff=True,
        )
        self.author_token = create_access_token(self.author)
        self.viewer_token = create_access_token(self.viewer)
        self.admin_token = create_access_token(self.admin)
        self.book = Book.objects.get(title='The Library at the End of the Lane')

    def test_review_spoiler_shield_vote_flag_and_moderation(self):
        created = self.client.post(
            f'/api/books/{self.book.id}/reviews',
            data={
                'rating': 5,
                'comment': 'Incredible final chapter reveal!',
                'hasSpoilers': True,
                'spoilerChapter': 3,
            },
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {self.author_token}',
        )
        self.assertEqual(created.status_code, 200)
        review_id = created.json()['id']

        hidden_view = self.client.get(
            f'/api/books/{self.book.id}/reviews',
            HTTP_AUTHORIZATION=f'Bearer {self.viewer_token}',
        ).json()
        self.assertTrue(hidden_view['items'][0]['hidden'])
        self.assertIsNone(hidden_view['items'][0]['comment'])

        revealed_view = self.client.get(
            f'/api/books/{self.book.id}/reviews',
            {'reveal': 'true'},
            HTTP_AUTHORIZATION=f'Bearer {self.viewer_token}',
        ).json()
        self.assertFalse(revealed_view['items'][0]['hidden'])
        self.assertEqual(revealed_view['items'][0]['comment'], 'Incredible final chapter reveal!')

        self_vote = self.client.put(
            f'/api/reviews/{review_id}/vote',
            data={'value': 1},
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {self.author_token}',
        )
        self.assertEqual(self_vote.status_code, 400)

        vote = self.client.put(
            f'/api/reviews/{review_id}/vote',
            data={'value': 1},
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {self.viewer_token}',
        )
        self.assertEqual(vote.status_code, 204)

        flag = self.client.post(
            f'/api/reviews/{review_id}/flag',
            data={'reason': 'Unmarked spoiler detail'},
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {self.viewer_token}',
        )
        self.assertEqual(flag.status_code, 200)

        queue = self.client.get(
            '/api/admin/reviews',
            HTTP_AUTHORIZATION=f'Bearer {self.admin_token}',
        )
        self.assertEqual(queue.status_code, 200)
        self.assertEqual(len(queue.json()), 1)

        mod = self.client.put(
            f'/api/admin/reviews/{review_id}',
            data={'status': 'Hidden', 'reason': 'Confirmed spoiler violation'},
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {self.admin_token}',
        )
        self.assertEqual(mod.status_code, 204)

    def test_recommendations_and_ai_discovery_endpoints(self):
        tags = self.client.get('/api/recommendations/tags')
        self.assertEqual(tags.status_code, 200)
        self.assertIn('Slow Burn', tags.json())

        structure = self.client.get('/api/recommendations/structure', {'tags': 'Slow Burn'})
        self.assertEqual(structure.status_code, 200)
        self.assertGreaterEqual(structure.json()['totalItems'], 1)

        trending = self.client.get('/api/recommendations/trending', {'period': 'week'})
        self.assertEqual(trending.status_code, 200)
        self.assertTrue(len(trending.json()['items']) > 0)

        for_you = self.client.get(
            '/api/recommendations/for-you',
            HTTP_AUTHORIZATION=f'Bearer {self.viewer_token}',
        )
        self.assertEqual(for_you.status_code, 200)
        self.assertIn('items', for_you.json())

        detective = self.client.post(
            '/api/ai/detective',
            data={'scene': 'A handwritten map in a small library', 'limit': 3},
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {self.viewer_token}',
        )
        self.assertEqual(detective.status_code, 200)
        self.assertEqual(detective.json()['status'], 'possible')

        mood = self.client.post(
            '/api/ai/mood-recommend',
            data={'journal': 'I feel tired and need comfort', 'desiredExperience': 'comfort', 'save': True},
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {self.viewer_token}',
        )
        self.assertEqual(mood.status_code, 200)
        self.assertTrue(mood.json()['saved'])
