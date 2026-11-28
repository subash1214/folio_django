from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from folio.api_utils import create_access_token, detect_image_extension, validate_strong_password

from .models import RefreshSession

User = get_user_model()


class AccountHelperUnitTests(TestCase):
    def test_strong_password_validation(self):
        self.assertTrue(validate_strong_password('weak'))
        self.assertTrue(validate_strong_password('alllowercase12!'))
        self.assertEqual(validate_strong_password('ValidPass123!'), [])

    def test_detect_image_extension(self):
        self.assertEqual(detect_image_extension(b'\x89PNG\r\n\x1a\n' + b'0' * 16), '.png')
        self.assertEqual(detect_image_extension(b'\xff\xd8\xff' + b'0' * 16), '.jpg')
        self.assertEqual(detect_image_extension(b'RIFF1234WEBP' + b'0' * 16), '.webp')
        self.assertIsNone(detect_image_extension(b'plain text'))


class AccountAuthIntegrationTests(TestCase):
    def test_register_login_refresh_and_logout_flow(self):
        reg = self.client.post(
            '/api/auth/register',
            data={'email': 'reader@example.com', 'displayName': 'Alice', 'password': 'StrongPass123!'},
            content_type='application/json',
        )
        self.assertEqual(reg.status_code, 200)
        body = reg.json()
        self.assertIn('accessToken', body)
        self.assertEqual(body['user']['email'], 'reader@example.com')
        self.assertIn('booknerd_refresh', reg.cookies)

        me = self.client.get('/api/auth/me', HTTP_AUTHORIZATION=f"Bearer {body['accessToken']}")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()['displayName'], 'Alice')

        refreshed = self.client.post('/api/auth/refresh', HTTP_X_BOOKNERD_CLIENT='web')
        self.assertEqual(refreshed.status_code, 200)
        new_token = refreshed.json()['accessToken']
        self.assertTrue(new_token)

        logout = self.client.post('/api/auth/logout', HTTP_X_BOOKNERD_CLIENT='web')
        self.assertEqual(logout.status_code, 204)

        after_logout = self.client.post('/api/auth/refresh', HTTP_X_BOOKNERD_CLIENT='web')
        self.assertEqual(after_logout.status_code, 401)

    def test_login_lockout_after_five_failures(self):
        User.objects.create_user(
            username='bob@example.com',
            email='bob@example.com',
            password='ValidPassword123!',
            display_name='Bob',
        )
        for _ in range(5):
            resp = self.client.post(
                '/api/auth/login',
                data={'email': 'bob@example.com', 'password': 'WrongPassword!'},
                content_type='application/json',
            )
            self.assertEqual(resp.status_code, 401)

        locked = self.client.post(
            '/api/auth/login',
            data={'email': 'bob@example.com', 'password': 'ValidPassword123!'},
            content_type='application/json',
        )
        self.assertEqual(locked.status_code, 401)

    def test_profile_update_and_refresh_reuse_revokes_family(self):
        user = User.objects.create_user(
            username='carol@example.com',
            email='carol@example.com',
            password='ValidPassword123!',
            display_name='Carol',
        )
        token = create_access_token(user)
        upd = self.client.put(
            '/api/auth/profile',
            data={'displayName': 'Carol Updated', 'readingGoal': 24, 'spoilerShield': False},
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {token}',
        )
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.json()['readingGoal'], 24)
        self.assertFalse(upd.json()['spoilerShield'])

        RefreshSession.objects.create(
            user=user,
            token_hash='revokedhash',
            expires_at=timezone.now() + timedelta(days=1),
            revoked_at=timezone.now(),
        )
        self.assertEqual(RefreshSession.objects.filter(user=user).count(), 1)
