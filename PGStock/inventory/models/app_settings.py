from django.db import models
from django.contrib.auth.models import User
from django.core.validators import MinValueValidator
from decimal import Decimal


class Settings(models.Model):
    """Paramètres globaux de l'application"""
    CURRENCY_CHOICES = [
        ('GNF', 'Franc Guinéen (GNF)'),
    ]
    
    company_name = models.CharField(max_length=200, default="GestionSTOCK", verbose_name="Nom de l'entreprise")
    company_logo = models.ImageField(upload_to='company_logos/', blank=True, null=True, verbose_name="Logo de l'entreprise")
    language = models.CharField(max_length=10, choices=[('fr', 'Français'), ('en', 'English')], default='fr', verbose_name="Langue")
    currency = models.CharField(max_length=3, choices=CURRENCY_CHOICES, default='GNF', verbose_name="Devise")
    default_order_type = models.CharField(max_length=20, choices=[('retail', 'Détail'), ('wholesale', 'Gros')], default='retail', verbose_name="Type de vente par défaut")
    email_notifications = models.BooleanField(default=True, verbose_name="Notifications par email")
    daily_reports = models.BooleanField(default=False, verbose_name="Rapports journaliers")
    new_customer_notifications = models.BooleanField(default=False, verbose_name="Notifications nouveaux clients")
    smart_rounding = models.BooleanField(default=False, verbose_name="Arrondi intelligent")
    
    class Meta:
        verbose_name = "Paramètres"
        verbose_name_plural = "Paramètres"

    def __str__(self):
        return "Paramètres de l'application"

    def save(self, *args, **kwargs):
        if not self.pk and Settings.objects.exists():
            # If you want to ensure only one instance, you can do it here
            # or just rely on the view to always get the first one.
            return Settings.objects.first()
        return super(Settings, self).save(*args, **kwargs)


