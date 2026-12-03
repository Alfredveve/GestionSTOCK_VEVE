"""Tests de l'inscription et de la réinitialisation du mot de passe."""
import re

from django.contrib.auth.models import User
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from .models import Notification

REGISTER = '/api/v1/auth/users/'
RESET = '/api/v1/auth/users/reset_password/'
CONFIRM = '/api/v1/auth/users/reset_password_confirm/'


class AuthTestBase(APITestCase):
    def setUp(self):
        cache.clear()  # remet à zéro les compteurs de throttle
        self.admin = User.objects.create_superuser('patron', 'patron@example.test', 'Patron2026!')
        self.vendeur = User.objects.create_user('vendeur', 'vendeur@example.test', 'Vendeur2026!')


class RegisterTests(AuthTestBase):
    def test_register_creates_inactive_account_and_notifies_admins(self):
        resp = self.client.post(REGISTER, {'username': 'nouveau', 'email': 'Nouveau@Example.test',
                                           'password': 'MotDePasse2026!'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        user = User.objects.get(username='nouveau')
        self.assertFalse(user.is_active)
        self.assertFalse(user.is_staff or user.is_superuser)
        self.assertEqual(user.email, 'nouveau@example.test')
        self.assertTrue(Notification.objects.filter(recipient=self.admin, title__icontains='demande').exists())

        # Compte inactif : la connexion est refusée tant qu'il n'est pas activé
        login = self.client.post('/api/v1/auth/token/', {'username': 'nouveau', 'password': 'MotDePasse2026!'},
                                 format='json')
        self.assertEqual(login.status_code, 401)
        user.is_active = True
        user.save()
        login = self.client.post('/api/v1/auth/token/', {'username': 'nouveau', 'password': 'MotDePasse2026!'},
                                 format='json')
        self.assertEqual(login.status_code, 200)

    def test_register_validation(self):
        resp = self.client.post(REGISTER, {'username': 'VENDEUR', 'email': 'pas-un-email', 'password': '123'},
                                format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(set(resp.data), {'username', 'email', 'password'})

        resp = self.client.post(REGISTER, {'username': 'autre', 'email': 'VENDEUR@example.test',
                                           'password': 'MotDePasse2026!'}, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('email', resp.data)
        self.assertFalse(User.objects.filter(username='autre').exists())

    def test_register_works_with_expired_token_header(self):
        self.client.credentials(HTTP_AUTHORIZATION='Bearer jeton.expire.invalide')
        resp = self.client.post(REGISTER, {'username': 'nouveau', 'email': 'n@example.test',
                                           'password': 'MotDePasse2026!'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)

    def test_throttled(self):
        from unittest import mock
        from rest_framework.throttling import ScopedRateThrottle
        with mock.patch.object(ScopedRateThrottle, 'THROTTLE_RATES', {'auth': '2/hour'}):
            codes = [self.client.post(RESET, {'identifier': 'x@example.test'}, format='json').status_code
                     for _ in range(3)]
        self.assertEqual(codes, [200, 200, 429])


@override_settings(FRONTEND_URL='http://localhost:5173')
class PasswordResetTests(AuthTestBase):
    def request_link(self, identifier):
        resp = self.client.post(RESET, {'identifier': identifier}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp

    def extract(self):
        self.assertEqual(len(mail.outbox), 1)
        m = re.search(r'/reset-password/([^/\s]+)/([^/\s]+)', mail.outbox[0].body)
        return m.group(1), m.group(2)

    def test_full_reset_flow_by_email_and_username(self):
        self.request_link('VENDEUR@example.test')
        self.assertEqual(mail.outbox[0].to, ['vendeur@example.test'])
        self.assertIn('http://localhost:5173/reset-password/', mail.outbox[0].body)
        uid, token = self.extract()

        resp = self.client.post(CONFIRM, {'uid': uid, 'token': token, 'new_password': '123'}, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('new_password', resp.data)

        resp = self.client.post(CONFIRM, {'uid': uid, 'token': token, 'new_password': 'Nouveau2026!x'},
                                format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.vendeur.refresh_from_db()
        self.assertTrue(self.vendeur.check_password('Nouveau2026!x'))

        # Le lien ne fonctionne qu'une fois
        resp = self.client.post(CONFIRM, {'uid': uid, 'token': token, 'new_password': 'Encore2026!y'},
                                format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('token', resp.data)

        mail.outbox.clear()
        self.request_link('vendeur')
        self.assertEqual(len(mail.outbox), 1)

    def test_unknown_or_inactive_account_gives_same_answer_without_email(self):
        known = self.request_link('vendeur@example.test').data
        mail.outbox.clear()
        unknown = self.request_link('inconnu@example.test').data
        self.assertEqual(known, unknown)
        User.objects.create_user('dormant', 'dormant@example.test', 'Dormant2026!', is_active=False)
        self.request_link('dormant@example.test')
        self.assertEqual(len(mail.outbox), 0)

    def test_invalid_token_or_uid(self):
        for payload in [{'uid': 'xx', 'token': 'yy'}, {'uid': '', 'token': ''},
                        {'uid': 'MQ', 'token': 'faux-jeton'}]:
            resp = self.client.post(CONFIRM, {**payload, 'new_password': 'Nouveau2026!x'}, format='json')
            self.assertEqual(resp.status_code, 400, payload)


class UserActivationTests(AuthTestBase):
    """Paramètres > Utilisateurs : activation des comptes créés par inscription."""

    def url(self, user):
        return f'/api/v1/users/{user.id}/set_active/'

    def test_admin_activates_pending_account(self):
        pending = User.objects.create_user('attente', 'attente@example.test', 'Attente2026!', is_active=False)
        self.client.force_authenticate(self.admin)
        listing = self.client.get('/api/v1/users/', {'page_size': 100})
        row = next(u for u in listing.data['results'] if u['username'] == 'attente')
        self.assertFalse(row['is_active'])

        resp = self.client.post(self.url(pending), {'is_active': True}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(resp.data['is_active'])
        pending.refresh_from_db()
        self.assertTrue(pending.is_active)

        resp = self.client.post(self.url(pending), {'is_active': 'oui'}, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_non_admin_forbidden_and_admin_cannot_disable_self(self):
        self.client.force_authenticate(self.vendeur)
        resp = self.client.post(self.url(self.admin), {'is_active': False}, format='json')
        self.assertEqual(resp.status_code, 403)

        self.client.force_authenticate(self.admin)
        resp = self.client.post(self.url(self.admin), {'is_active': False}, format='json')
        self.assertEqual(resp.status_code, 400)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.is_active)

    def test_registration_notification_links_to_users_tab(self):
        self.client.post(REGISTER, {'username': 'nouveau', 'email': 'n@example.test',
                                    'password': 'MotDePasse2026!'}, format='json')
        notif = Notification.objects.get(recipient=self.admin)
        self.assertEqual(notif.link, '/settings?tab=users')
