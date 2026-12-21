from django.db import models
from django.contrib.auth.models import User
from django.core.validators import MinValueValidator
from decimal import Decimal
from .catalog import Client, Product
from .sales import Invoice, InvoiceItem

class Quote(models.Model):
    """Devis client"""
    STATUS_CHOICES = [
        ('draft', 'Brouillon'),
        ('sent', 'Envoyé'),
        ('accepted', 'Accepté'),
        ('rejected', 'Rejeté'),
        ('converted', 'Converti en facture'),
    ]
    
    QUOTE_TYPES = [
        ('retail', 'Vente au détail'),
        ('wholesale', 'Vente en gros'),
    ]
    
    quote_number = models.CharField(max_length=50, unique=True, verbose_name="Numéro de devis")
    client = models.ForeignKey(Client, on_delete=models.PROTECT, verbose_name="Client")
    quote_type = models.CharField(max_length=20, choices=QUOTE_TYPES, default='retail', verbose_name="Type de devis")
    date_issued = models.DateField(verbose_name="Date d'émission")
    valid_until = models.DateField(verbose_name="Valide jusqu'au")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='draft', verbose_name="Statut")
    subtotal = models.DecimalField(max_digits=20, decimal_places=2, default=0, verbose_name="Sous-total")
    total_amount = models.DecimalField(max_digits=20, decimal_places=2, default=0, verbose_name="Total")
    notes = models.TextField(blank=True, verbose_name="Notes")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name="Créé par")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Date de création")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Dernière modification")

    class Meta:
        verbose_name = "Devis"
        verbose_name_plural = "Devis"
        ordering = ['-date_issued']

    def __str__(self):
        return f"Devis {self.quote_number} - {self.client.name}"

    def calculate_totals(self):
        """Calcule les totaux du devis"""
        from decimal import Decimal, ROUND_HALF_UP
        items = self.quoteitem_set.all()
        # Calculer le sous-total et quantifier à 2 décimales
        self.subtotal = sum(item.get_total() for item in items)
        self.subtotal = Decimal(str(self.subtotal)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        
        # Calculer le total (NO TAX)
        self.total_amount = self.subtotal.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        self.save()

    def generate_quote_number(self):
        """Génère un numéro de devis unique"""
        from datetime import datetime
        year = datetime.now().year
        last_quote = Quote.objects.filter(quote_number__startswith=f'QUO-{year}').order_by('-quote_number').first()
        if last_quote:
            last_num = int(last_quote.quote_number.split('-')[-1])
            new_num = last_num + 1
        else:
            new_num = 1
        return f'QUO-{year}-{new_num:05d}'

    def convert_to_invoice(self):
        """Convertit le devis en facture"""
        if self.status == 'converted':
            return None
        
        point_of_sale = None
        if self.created_by_id:
            profile = getattr(self.created_by, 'profile', None)
            point_of_sale = getattr(profile, 'point_of_sale', None)

        # Créer la facture (le numéro est généré automatiquement par Invoice.save)
        invoice = Invoice.objects.create(
            client=self.client,
            invoice_type=self.quote_type,
            point_of_sale=point_of_sale,
            date_issued=self.date_issued,
            date_due=self.valid_until,
            status='draft',
            notes=f"Converti du devis {self.quote_number}\n{self.notes}",
            created_by=self.created_by
        )
        
        # Copier les items
        for quote_item in self.quoteitem_set.all():
            InvoiceItem.objects.create(
                invoice=invoice,
                product=quote_item.product,
                quantity=quote_item.quantity,
                unit_price=quote_item.unit_price,
                is_wholesale=quote_item.is_wholesale,
                discount=quote_item.discount,
                total=quote_item.total
            )

        # Recalculer les totaux ET le bénéfice (prix d'achat figés sur les lignes)
        invoice.calculate_totals()

        # Mettre Ã  jour le statut du devis
        self.status = 'converted'
        self.save()
        
        return invoice


class QuoteItem(models.Model):
    """Ligne de devis"""
    quote = models.ForeignKey(Quote, on_delete=models.CASCADE, verbose_name="Devis")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, verbose_name="Produit")
    quantity = models.IntegerField(validators=[MinValueValidator(1)], verbose_name="Quantité")
    unit_price = models.DecimalField(max_digits=20, decimal_places=2, verbose_name="Prix unitaire")
    is_wholesale = models.BooleanField(default=False, verbose_name="Vendu en gros lot")
    discount = models.DecimalField(max_digits=5, decimal_places=2, default=0, verbose_name="Remise (%)")
    total = models.DecimalField(max_digits=20, decimal_places=2, verbose_name="Total")

    class Meta:
        verbose_name = "Ligne de devis"
        verbose_name_plural = "Lignes de devis"

    def __str__(self):
        return f"{self.product.name} x {self.quantity}"

    def get_total(self):
        """Calcule le total de la ligne"""
        from decimal import Decimal, ROUND_HALF_UP
        subtotal = Decimal(str(self.quantity)) * Decimal(str(self.unit_price))
        discount_amount = subtotal * (Decimal(str(self.discount or 0)) / Decimal('100'))
        total = subtotal - discount_amount
        # Quantifier Ã  2 décimales
        return Decimal(str(total)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    def save(self, *args, **kwargs):
        self.total = self.get_total()
        super().save(*args, **kwargs)


