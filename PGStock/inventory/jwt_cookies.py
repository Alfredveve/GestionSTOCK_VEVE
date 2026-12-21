"""
Authentification JWT par cookies httpOnly.

Les jetons ne sont plus accessibles au JavaScript (donc plus volables par XSS) :
- access_token  : cookie httpOnly, envoyé sur tout le site
- refresh_token : cookie httpOnly, envoyé uniquement sous /api/v1/auth/

Une requête authentifiée par cookie qui modifie des données (POST, PUT, PATCH, DELETE)
doit présenter le jeton CSRF (en-tête X-CSRFToken). Les requêtes qui portent un en-tête
Authorization (clients non navigateur, ex. scanner) ne sont pas concernées par le CSRF,
car un navigateur ne les envoie jamais automatiquement.
"""
from django.conf import settings
from rest_framework.authentication import SessionAuthentication
from rest_framework_simplejwt.authentication import JWTAuthentication

ACCESS_COOKIE = 'access_token'
REFRESH_COOKIE = 'refresh_token'
REFRESH_COOKIE_PATH = '/api/v1/auth/'
SAFE_METHODS = ('GET', 'HEAD', 'OPTIONS')


def _cookie_options(path, lifetime):
    return {
        'max_age': int(lifetime.total_seconds()),
        'httponly': True,
        'secure': settings.SESSION_COOKIE_SECURE,  # HTTPS obligatoire en production
        'samesite': 'Lax',
        'path': path,
    }


def set_auth_cookies(response, access, refresh):
    lifetimes = settings.SIMPLE_JWT
    response.set_cookie(ACCESS_COOKIE, access,
                        **_cookie_options('/', lifetimes['ACCESS_TOKEN_LIFETIME']))
    response.set_cookie(REFRESH_COOKIE, refresh,
                        **_cookie_options(REFRESH_COOKIE_PATH, lifetimes['REFRESH_TOKEN_LIFETIME']))
    return response


def clear_auth_cookies(response):
    response.delete_cookie(ACCESS_COOKIE, path='/', samesite='Lax')
    response.delete_cookie(REFRESH_COOKIE, path=REFRESH_COOKIE_PATH, samesite='Lax')
    return response


class CookieJWTAuthentication(JWTAuthentication):
    """
    Lit le jeton d'accès dans l'en-tête Authorization, sinon dans le cookie httpOnly.
    Un cookie ne peut modifier une donnée qu'avec un jeton CSRF valide.
    """

    def authenticate(self, request):
        if self.get_header(request) is not None:
            return super().authenticate(request)

        raw_token = request.COOKIES.get(ACCESS_COOKIE)
        if not raw_token:
            return None

        validated_token = self.get_validated_token(raw_token.encode())
        if request.method not in SAFE_METHODS:
            SessionAuthentication().enforce_csrf(request)  # lève PermissionDenied si invalide
        return self.get_user(validated_token), validated_token
