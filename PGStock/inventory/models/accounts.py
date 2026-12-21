from django.db import models
from django.contrib.auth.models import User
from django.core.validators import MinValueValidator
from decimal import Decimal
from .catalog import PointOfSale


class PasswordResetCode(models.Model):
    """Code de réinitialisation de mot de passe"""
    user = models.ForeignKey(User, on_delete=models.CASCADE, verbose_name="Utilisateur")
    code = models.CharField(max_length=6, verbose_name="Code de vérification")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Date de création")
    expires_at = models.DateTimeField(verbose_name="Date d'expiration")
    used = models.BooleanField(default=False, verbose_name="Utilisé")

    class Meta:
        verbose_name = "Code de réinitialisation"
        verbose_name_plural = "Codes de réinitialisation"
        ordering = ['-created_at']

    def __str__(self):
        return f"Code pour {self.user.username}"

    def is_valid(self):
        """Vérifie si le code est valide (non expiré et non utilisé)"""
        from django.utils import timezone
        return not self.used and self.expires_at > timezone.now()


class UserProfile(models.Model):
    """Profil utilisateur étendu"""
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile', verbose_name="Utilisateur")
    avatar = models.ImageField(upload_to='avatars/', blank=True, null=True, verbose_name="Photo de profil")
    point_of_sale = models.ForeignKey(
        PointOfSale,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        verbose_name="Point de vente assigné",
        help_text="Point de vente oÃ¹ travaille cet utilisateur"
    )
    
    class Meta:
        verbose_name = "Profil utilisateur"
        verbose_name_plural = "Profils utilisateurs"

    def __str__(self):
        return f"Profil de {self.user.username}"

# Signal pour créer/mettre Ã  jour le profil automatiquement
from django.db.models.signals import post_save
from django.dispatch import receiver

@receiver(post_save, sender=User)
def create_user_profile(sender, instance, created, **kwargs):
    if created:
        UserProfile.objects.create(user=instance)

@receiver(post_save, sender=User)
def save_user_profile(sender, instance, **kwargs):
    # Only try to save if the profile exists
    # We do not attempt to create it here to avoid conflicts with create_user_profile
    try:
        instance.profile.save()
    except UserProfile.DoesNotExist:
        # If it doesn't exist and wasn't created by the other signal (e.g. legacy data),
        # we might want to create it, but for now let's be safe.
        # Actually, create_user_profile handles creation.
        pass

