"""
Endpoints publics d'authentification : inscription et mot de passe oublié.

Sécurité :
- Un compte créé par inscription est INACTIF : il ne peut pas se connecter tant
  qu'un administrateur ne l'a pas activé (les administrateurs sont notifiés).
- La demande de réinitialisation répond toujours la même chose, que le compte
  existe ou non, pour ne pas révéler quels identifiants sont enregistrés.
- Le lien de réinitialisation est à usage unique et expire
  (PASSWORD_RESET_TIMEOUT de Django).
- Le nombre de requêtes est limité (throttle « auth »).
"""
import logging

from django.conf import settings
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.core.validators import validate_email
from django.db import transaction
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from django.middleware.csrf import get_token
from rest_framework.authentication import SessionAuthentication
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .jwt_cookies import REFRESH_COOKIE, clear_auth_cookies, set_auth_cookies
from .models import Notification

logger = logging.getLogger(__name__)


class LoginView(TokenObtainPairView):
    """
    POST auth/token/ — connexion, limitée contre la force brute (scope « login »).
    Les jetons sont posés en cookies httpOnly ; le corps ne les contient pas.
    """

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code != 200:
            return response
        clean = Response({'detail': 'Connexion réussie.'}, status=status.HTTP_200_OK)
        set_auth_cookies(clean, response.data['access'], response.data['refresh'])
        get_token(request)  # fournit le cookie CSRF nécessaire aux requêtes suivantes
        return clean


class CookieTokenRefreshView(APIView):
    """POST auth/token/refresh/ — renouvelle les jetons à partir du cookie refresh (rotation)."""

    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        SessionAuthentication().enforce_csrf(request)
        raw_refresh = request.COOKIES.get(REFRESH_COOKIE)
        if not raw_refresh:
            return Response({'detail': 'Session expirée.'}, status=status.HTTP_401_UNAUTHORIZED)
        serializer = TokenRefreshSerializer(data={'refresh': raw_refresh})
        serializer.is_valid(raise_exception=True)  # InvalidToken -> 401
        data = serializer.validated_data
        response = Response({'detail': 'Session renouvelée.'})
        return set_auth_cookies(response, data['access'], data.get('refresh', raw_refresh))


class CookieLogoutView(APIView):
    """POST auth/logout/ — invalide le refresh token côté serveur et efface les cookies."""

    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        SessionAuthentication().enforce_csrf(request)
        raw_refresh = request.COOKIES.get(REFRESH_COOKIE)
        if raw_refresh:
            try:
                RefreshToken(raw_refresh).blacklist()
            except TokenError:
                pass  # déjà expiré ou invalide : rien à invalider
        return clear_auth_cookies(Response({'detail': 'Déconnexion effectuée.'}))

RESET_REQUEST_MESSAGE = (
    "Si un compte actif correspond à cet identifiant, un email contenant "
    "un lien de réinitialisation vient d'être envoyé."
)


class PublicAuthView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []  # un jeton expiré ne doit pas bloquer ces pages publiques
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'


class RegisterView(PublicAuthView):
    """POST auth/users/ — demande de création de compte (compte inactif)."""

    def post(self, request):
        username = (request.data.get('username') or '').strip()
        email = (request.data.get('email') or '').strip().lower()
        password = request.data.get('password') or ''

        errors = {}
        if not username:
            errors['username'] = ["Le nom d'utilisateur est obligatoire."]
        elif len(username) > 150:
            errors['username'] = ["Le nom d'utilisateur ne doit pas dépasser 150 caractères."]
        elif User.objects.filter(username__iexact=username).exists():
            errors['username'] = ["Ce nom d'utilisateur est déjà pris."]

        try:
            validate_email(email)
            if User.objects.filter(email__iexact=email).exists():
                errors['email'] = ["Un compte utilise déjà cette adresse email."]
        except DjangoValidationError:
            errors['email'] = ["Adresse email invalide."]

        try:
            validate_password(password, user=User(username=username, email=email))
        except DjangoValidationError as e:
            errors['password'] = list(e.messages)

        if errors:
            return Response(errors, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            user = User.objects.create_user(username=username, email=email, password=password,
                                            is_active=False)
            Notification.objects.bulk_create([
                Notification(
                    recipient=admin,
                    title="Nouvelle demande de compte",
                    message=(f"{username} ({email}) a demandé un compte. Activez-le dans "
                             f"Paramètres > Utilisateurs pour lui donner accès."),
                    notification_type='warning',
                    link='/settings?tab=users',
                )
                for admin in User.objects.filter(is_superuser=True, is_active=True)
            ])

        return Response(
            {"message": "Compte créé. Un administrateur doit l'activer avant votre première connexion."},
            status=status.HTTP_201_CREATED,
        )


class PasswordResetRequestView(PublicAuthView):
    """POST auth/users/reset_password/ — envoie un lien de réinitialisation par email."""

    def post(self, request):
        identifier = (request.data.get('identifier') or '').strip()
        if not identifier:
            return Response({"identifier": ["Indiquez votre email ou votre nom d'utilisateur."]},
                            status=status.HTTP_400_BAD_REQUEST)

        lookup = {'email__iexact': identifier} if '@' in identifier else {'username__iexact': identifier}
        for user in User.objects.filter(is_active=True, **lookup).exclude(email=''):
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            link = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password/{uid}/{token}"
            try:
                send_mail(
                    "Réinitialisation de votre mot de passe",
                    (f"Bonjour {user.get_username()},\n\n"
                     f"Pour choisir un nouveau mot de passe, ouvrez ce lien :\n{link}\n\n"
                     "Ce lien ne fonctionne qu'une fois et expire automatiquement. "
                     "Si vous n'êtes pas à l'origine de cette demande, ignorez cet email."),
                    settings.DEFAULT_FROM_EMAIL,
                    [user.email],
                )
            except Exception:  # l'échec d'envoi ne doit rien révéler au demandeur
                logger.exception("Échec d'envoi de l'email de réinitialisation (user id %s)", user.pk)

        return Response({"message": RESET_REQUEST_MESSAGE})


class PasswordResetConfirmView(PublicAuthView):
    """POST auth/users/reset_password_confirm/ — applique le nouveau mot de passe."""

    def post(self, request):
        invalid = Response({"token": ["Ce lien est invalide ou a expiré. Refaites une demande."]},
                           status=status.HTTP_400_BAD_REQUEST)
        try:
            pk = force_str(urlsafe_base64_decode(request.data.get('uid') or ''))
            user = User.objects.get(pk=pk, is_active=True)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            return invalid
        if not default_token_generator.check_token(user, request.data.get('token') or ''):
            return invalid

        new_password = request.data.get('new_password') or ''
        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as e:
            return Response({"new_password": list(e.messages)}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_password)  # change le hash : le lien devient inutilisable
        user.save(update_fields=['password'])
        return Response({"message": "Mot de passe réinitialisé. Vous pouvez vous connecter."})
