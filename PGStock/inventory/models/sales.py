from django.db import models
from django.contrib.auth.models import User
from django.core.validators import MinValueValidator
from decimal import Decimal
from .app_settings import Settings
from .catalog import Client, PointOfSale, Product, Supplier
from .stock import StockMovement
import logging

logger = logging.getLogger(__name__)


class Invoice(models.Model):
    """Facture client"""
    STATUS_CHOICES = [
        ('draft', 'Brouillon'),
        ('sent', 'Envoyée'),
        ('paid', 'Payée'),
        ('cancelled', 'Annulée'),
    ]
    
    INVOICE_TYPES = [
        ('retail', 'Vente au détail'),
        ('wholesale', 'Vente en gros'),
    ]

    invoice_number = models.CharField(max_length=50, unique=True, verbose_name="Numéro de facture")
    client = models.ForeignKey(Client, on_delete=models.PROTECT, verbose_name="Client")
    invoice_type = models.CharField(max_length=20, choices=INVOICE_TYPES, default='retail', verbose_name="Type de vente")
    point_of_sale = models.ForeignKey(
        PointOfSale,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        verbose_name="Point de vente",
        help_text="Point de vente d'oÃ¹ provient cette facture"
    )
    date_issued = models.DateField(verbose_name="Date d'émission")
    date_due = models.DateField(verbose_name="Date d'échéance")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='draft', verbose_name="Statut")
    subtotal = models.DecimalField(max_digits=20, decimal_places=2, default=0, verbose_name="Sous-total")
    discount_amount = models.DecimalField(max_digits=20, decimal_places=2, default=0, verbose_name="Remise globale")
    total_amount = models.DecimalField(max_digits=20, decimal_places=2, default=0, verbose_name="Total")
    total_profit = models.DecimalField(max_digits=20, decimal_places=2, default=0, verbose_name="Bénéfice Total")
    notes = models.TextField(blank=True, verbose_name="Notes")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name="Créé par")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Date de création")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Dernière modification")
    stock_deducted = models.BooleanField(default=False, verbose_name="Stock déduit", help_text="Indique si le stock a déjÃ  été déduit pour cette facture")

    class Meta:
        verbose_name = "Facture"
        verbose_name_plural = "Factures"
        ordering = ['-date_issued']

    def __str__(self):
        return f"Facture {self.invoice_number} - {self.client.name}"

    def save(self, *args, **kwargs):
        # Génération automatique du numéro de facture
        if not self.invoice_number:
            self.invoice_number = self.generate_invoice_number()
            
        super().save(*args, **kwargs)
        
        # Déduction automatique du stock si la facture est validée (payée ou envoyée)
        # et que le stock n'a pas encore été déduit.
        # Skip this if we're doing a partial update with update_fields
        # L'erreur de stock (stock insuffisant...) est propagée : avant, elle était
        # ignorée et la facture passait payée/envoyée sans que le stock soit déduit.
        if 'update_fields' not in kwargs:
            if self.status in ['paid', 'sent'] and not self.stock_deducted and self.point_of_sale:
                self.deduct_stock()
            elif self.status in ['cancelled', 'draft'] and self.stock_deducted and self.point_of_sale:
                # Annulation / retour en brouillon : on restitue le stock
                self.restore_stock()


    def calculate_totals(self):
        """Calcule les totaux de la facture"""
        from decimal import Decimal, ROUND_HALF_UP
        items = self.invoiceitem_set.all()
        # Calculer le sous-total et quantifier à 2 décimales
        self.subtotal = sum(item.get_total() for item in items)
        self.subtotal = Decimal(str(self.subtotal)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

        # La remise globale effective ne peut pas dépasser le sous-total
        discount = min(Decimal(str(self.discount_amount or 0)), self.subtotal)

        # Calculer le total (NO TAX)
        self.total_amount = (self.subtotal - discount).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

        # Calculer le bénéfice total (Somme des marges des lignes - remise globale effective)
        self.total_profit = sum((item.margin for item in items), Decimal('0.00')) - discount
        self.total_profit = Decimal(str(self.total_profit)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

        self.save()

    def generate_invoice_number(self):
        """Génère un numéro de facture unique"""
        from datetime import datetime
        year = datetime.now().year
        last_invoice = Invoice.objects.filter(invoice_number__startswith=f'INV-{year}').order_by('-invoice_number').first()
        if last_invoice:
            last_num = int(last_invoice.invoice_number.split('-')[-1])
            new_num = last_num + 1
        else:
            new_num = 1
        return f'INV-{year}-{new_num:05d}'

    def get_amount_paid(self):
        """Retourne le montant total payé"""
        from django.db.models import Sum
        from decimal import ROUND_HALF_UP
        total = self.payment_set.aggregate(total=Sum('amount'))['total']
        if total:
            # Quantifier Ã  2 décimales pour éviter les erreurs d'arrondi
            return Decimal(str(total)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        return Decimal('0.00')

    def get_remaining_amount(self):
        """Retourne le solde Ã  payer (Decimal)"""
        from decimal import ROUND_HALF_UP
        
        # Si la facture est marquée comme payée, le solde est 0
        if self.status == 'paid':
            return Decimal('0.00')
            
        balance = self.total_amount - self.get_amount_paid()
        # Quantifier Ã  2 décimales
        balance = Decimal(str(balance)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        # Un trop-perçu ne crée pas de solde négatif
        if balance < Decimal('0.01'):
            balance = Decimal('0.00')
        return balance

    def get_balance(self):
        """Retourne le solde Ã  payer formaté (String)"""
        balance = self.get_remaining_amount()
        
        # Récupérer la devise depuis les paramètres
        try:
            settings = Settings.objects.first()
            currency = settings.currency if settings else 'GNF'
        except:
            currency = 'GNF'
            
        # Si payé ou solde nul, retourner 0.00 avec devise
        if balance == Decimal('0.00'):
            return f"0.00 {currency}"
            
        return f"{balance} {currency}"

    def is_overdue(self):
        """Vérifie si la facture est en retard"""
        from datetime import date
        return self.status != 'paid' and self.date_due < date.today()

    def update_status(self):
        """Met Ã  jour le statut de la facture en fonction des paiements"""
        if self.status == 'cancelled':
            return
        paid = self.get_amount_paid()
        if self.status != 'paid' and self.total_amount > 0 and paid >= self.total_amount:
            # Payée intégralement (y compris en cas de trop-perçu)
            self.status = 'paid'
            self.save(update_fields=['status', 'updated_at'])
            try:
                self.deduct_stock()
            except Exception:
                # Le paiement est enregistré même si la déduction échoue (stock à corriger)
                logger.exception("Déduction du stock impossible pour la facture %s", self.invoice_number)

    
    def deduct_stock(self):
        """Déduit le stock pour cette facture (appelé quand la facture est payée/envoyée)"""
        # Éviter de déduire deux fois
        if self.stock_deducted:
            return
        
        # Vérifier qu'on a des items à déduire
        items = self.invoiceitem_set.all()
        if not items.exists():
            return

        # Vérifier qu'on a un point de vente
        if not self.point_of_sale:
            raise ValueError("Impossible de déduire le stock : aucun point de vente associé à cette facture.")
        
        # Créer un mouvement de stock pour chaque item de la facture
        # (atomique : soit toutes les lignes sont déduites, soit aucune)
        from django.db import transaction
        with transaction.atomic():
            for item in items:
                StockMovement.objects.create(
                    product=item.product,
                    movement_type='exit',
                    quantity=item.quantity,
                    is_wholesale=item.is_wholesale,
                    from_point_of_sale=self.point_of_sale,
                    reference=f"Facture {self.invoice_number}",
                    notes=f"Sortie automatique ({'Gros' if item.is_wholesale else 'Détail'}) pour facture {self.invoice_number}",
                    user=self.created_by
                )

            # Marquer comme déduit
            self.stock_deducted = True
            self.save(update_fields=['stock_deducted'])

    def restore_stock(self):
        """Restaure le stock pour cette facture (appelé quand la facture est annulée)"""
        # Si le stock n'a pas été déduit, rien Ã  faire
        if not self.stock_deducted:
            return
        
        # Vérifier qu'on a un point de vente
        if not self.point_of_sale:
            raise ValueError("Impossible de restaurer le stock : aucun point de vente associé Ã  cette facture.")
        
        # Créer un mouvement de retour pour chaque item de la facture
        items = self.invoiceitem_set.all()
        for item in items:
            StockMovement.objects.create(
                product=item.product,
                movement_type='return',
                quantity=item.quantity,
                is_wholesale=item.is_wholesale,
                from_point_of_sale=self.point_of_sale,
                reference=f"Annulation Facture {self.invoice_number}",
                notes=f"Retour automatique ({'Gros' if item.is_wholesale else 'Détail'}) suite Ã  annulation facture {self.invoice_number}",
                user=self.created_by
            )
        
        # Marquer comme non déduit
        self.stock_deducted = False
        self.save(update_fields=['stock_deducted'])


class InvoiceItem(models.Model):
    """Ligne de facture"""
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, verbose_name="Facture")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, verbose_name="Produit")
    quantity = models.IntegerField(validators=[MinValueValidator(1)], verbose_name="Quantité")
    unit_price = models.DecimalField(max_digits=20, decimal_places=2, verbose_name="Prix unitaire")
    is_wholesale = models.BooleanField(default=False, verbose_name="Vendu en gros lot")
    discount = models.DecimalField(max_digits=5, decimal_places=2, default=0, null=True, blank=True, verbose_name="Remise (%)")
    total = models.DecimalField(max_digits=20, decimal_places=2, verbose_name="Total")
    purchase_price = models.DecimalField(max_digits=20, decimal_places=2, default=0, verbose_name="Prix d'achat unitaire")
    margin = models.DecimalField(max_digits=20, decimal_places=2, default=0, verbose_name="Marge")

    class Meta:
        verbose_name = "Ligne de facture"
        verbose_name_plural = "Lignes de facture"

    def __str__(self):
        return f"{self.product.name} x {self.quantity}"

    def get_total(self):
        """Calcule le total de la ligne"""
        from decimal import Decimal, ROUND_HALF_UP
        subtotal = self.quantity * self.unit_price
        
        # Gérer le cas oÃ¹ discount est None
        discount_value = self.discount if self.discount is not None else Decimal('0')
        discount_decimal = Decimal(str(discount_value))
        
        discount_amount = subtotal * (discount_decimal / Decimal('100'))
        total = subtotal - discount_amount
        # Quantifier Ã  2 décimales
        return Decimal(str(total)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    def save(self, *args, **kwargs):
        self.total = self.get_total()
        
        # Fixer le prix d'achat au moment de la vente pour l'historique
        if not hasattr(self, 'purchase_price') or not self.purchase_price :
            if self.is_wholesale:
                self.purchase_price = self.product.wholesale_purchase_price or (
                    self.product.purchase_price * self.product.units_per_box
                )
            else:
                self.purchase_price = self.product.purchase_price
        
        # Calculer la marge de cette ligne
        # Marge = Total ligne - (Quantité * Prix d'achat)
        from decimal import Decimal
        cost = Decimal(str(self.quantity)) * Decimal(str(self.purchase_price))
        self.margin = self.total - cost
        
        super().save(*args, **kwargs)


class Receipt(models.Model):
    """Bon de réception fournisseur"""
    STATUS_CHOICES = [
        ('draft', 'Brouillon'),
        ('received', 'Reçu'),
        ('validated', 'Validé'),
    ]
    
    receipt_number = models.CharField(max_length=50, unique=True, verbose_name="Numéro de bon")
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, verbose_name="Fournisseur")
    point_of_sale = models.ForeignKey(
        PointOfSale,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        verbose_name="Point de vente",
        help_text="Point de vente oÃ¹ les marchandises sont reçues"
    )
    date_received = models.DateField(verbose_name="Date de réception")
    supplier_reference = models.CharField(max_length=100, blank=True, verbose_name="Référence fournisseur")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='draft', verbose_name="Statut")
    total_amount = models.DecimalField(max_digits=20, decimal_places=2, default=0, verbose_name="Montant total")
    notes = models.TextField(blank=True, verbose_name="Notes")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name="Créé par")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Date de création")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Dernière modification")
    stock_added = models.BooleanField(default=False, verbose_name="Stock ajouté", help_text="Indique si le stock a déjÃ  été ajouté pour ce bon")
    delivery_costs = models.DecimalField(max_digits=20, decimal_places=2, default=0, verbose_name="Frais de livraison", help_text="Frais de transport, douane, etc. Ã  repartir sur le coût des produits")
    delivery_costs_distributed = models.BooleanField(
        default=False,
        verbose_name="Frais répartis",
        help_text="Indique si les frais de livraison ont déjà été intégrés au coût unitaire des lignes"
    )

    class Meta:
        verbose_name = "Bon de réception"
        verbose_name_plural = "Bons de réception"
        ordering = ['-date_received']

    def __str__(self):
        return f"Bon {self.receipt_number} - {self.supplier.name}"

    def calculate_total(self):
        """Calcule le total du bon"""
        from decimal import Decimal, ROUND_HALF_UP
        items = self.receiptitem_set.all()
        total = sum((item.get_total() for item in items), Decimal('0.00'))
        # Tant que les frais de livraison ne sont pas intégrés au coût des lignes,
        # ils s'ajoutent au total (le montant total du bon est toujours marchandise + frais).
        if not self.delivery_costs_distributed:
            total += Decimal(str(self.delivery_costs or 0))
        # Quantifier Ã  2 décimales
        self.total_amount = Decimal(str(total)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        self.save()

    def generate_receipt_number(self):
        """Génère un numéro de bon unique"""
        from datetime import datetime
        year = datetime.now().year
        last_receipt = Receipt.objects.filter(receipt_number__startswith=f'REC-{year}').order_by('-receipt_number').first()
        if last_receipt:
            last_num = int(last_receipt.receipt_number.split('-')[-1])
            new_num = last_num + 1
        else:
            new_num = 1
        return f'REC-{year}-{new_num:05d}'
    
    def distribute_delivery_costs(self):
        """
        Répartit les frais de livraison sur les articles du bon au prorata de leur valeur.
        Met Ã  jour le coût unitaire (unit_cost) de chaque ligne.
        Cette méthode doit être appelée AVANT l'ajout en stock.
        """
        from decimal import Decimal, ROUND_HALF_UP
        # Les frais ne doivent être répartis qu'une seule fois (sinon une
        # annulation puis revalidation du bon les ajoutait deux fois au coût)
        if self.delivery_costs_distributed or self.delivery_costs <= 0:
            return

        items = self.receiptitem_set.all()
        # Calculer la valeur totale de la marchandise (hors frais)
        # On s'assure de tout convertir en Decimal pour éviter les erreurs de type
        total_merchandise = sum(Decimal(str(item.quantity)) * Decimal(str(item.unit_cost)) for item in items)
        
        if total_merchandise == Decimal('0'):
            return

        delivery_costs_decimal = Decimal(str(self.delivery_costs))

        # Répartir les frais
        for item in items:
            # Valeur de la ligne
            quantity_decimal = Decimal(str(item.quantity))
            unit_cost_decimal = Decimal(str(item.unit_cost))
            line_value = quantity_decimal * unit_cost_decimal
            
            # Part des frais pour cette ligne = (Valeur Ligne / Total Marchandise) * Frais
            line_share = (line_value / total_merchandise) * delivery_costs_decimal
            
            # Coût supplémentaire par unité
            if item.quantity > 0:
                cost_per_unit_increase = line_share / quantity_decimal
                
                # Mise Ã  jour du coût unitaire
                # On force la conversion en string puis decimal pour éviter tout float résiduel
                raw_new_cost = unit_cost_decimal + cost_per_unit_increase
                item.unit_cost = Decimal(str(raw_new_cost)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
                
                item.save()

        self.delivery_costs_distributed = True
        # Recalculer le total
        self.calculate_total()

    def add_stock(self):
        """Ajoute le stock pour ce bon de réception (appelé quand le bon est reçu/validé)"""
        # Ã‰viter d'ajouter deux fois
        if self.stock_added:
            return
        
        # Vérifier qu'on a un point de vente
        if not self.point_of_sale:
            raise ValueError("Impossible d'ajouter le stock : aucun point de vente associé Ã  ce bon de réception.")
        
        # Appliquer la répartition des frais avant d'ajouter en stock
        # UNIQUEMENT si cela n'a pas déjÃ  été fait (difficile Ã  savoir, donc on le fait ici pour être sûr au moment de la validation)
        # Note: Idéalement on devrait le faire une seule fois.
        self.distribute_delivery_costs()

        # Créer un mouvement de stock pour chaque item du bon
        from django.db import transaction
        with transaction.atomic():
            for item in self.receiptitem_set.all():
                movement = StockMovement(
                    product=item.product,
                    movement_type='entry',
                    quantity=item.quantity,
                    is_wholesale=item.is_wholesale,
                    from_point_of_sale=self.point_of_sale,
                    reference=f"Bon {self.receipt_number}",
                    notes=f"Entrée automatique ({'Gros' if item.is_wholesale else 'Détail'}) pour bon de réception {self.receipt_number}",
                    user=self.created_by
                )
                # Respecter l'unité de la ligne (gros ou détail)
                movement._explicit_wholesale = True
                movement.save()

            # Marquer comme ajouté
            self.stock_added = True
            self.save(update_fields=['stock_added'])

    def revert_stock(self):
        """Annule l'ajout de stock pour ce bon (appelé quand le bon est annulé/brouillon)"""
        # Si le stock n'a pas été ajouté, rien Ã  faire
        if not self.stock_added:
            return
        
        # Vérifier qu'on a un point de vente
        if not self.point_of_sale:
            raise ValueError("Impossible d'annuler le stock : aucun point de vente associé Ã  ce bon.")
        
        # Créer un mouvement de correction (sortie/ajustement) pour chaque item
        # On utilise 'adjustment' ou 'exit' pour retirer le stock ajouté par erreur
        items = self.receiptitem_set.all()
        for item in items:
            StockMovement.objects.create(
                product=item.product,
                movement_type='exit',
                quantity=item.quantity,
                is_wholesale=item.is_wholesale,
                from_point_of_sale=self.point_of_sale,
                reference=f"Annulation Bon {self.receipt_number}",
                notes=f"Correction automatique ({'Gros' if item.is_wholesale else 'Détail'}) suite Ã  annulation bon {self.receipt_number}",
                user=self.created_by
            )
        
        # Marquer comme non ajouté
        self.stock_added = False
        self.save(update_fields=['stock_added'])


class ReceiptItem(models.Model):
    """Ligne de bon de réception"""
    receipt = models.ForeignKey(Receipt, on_delete=models.CASCADE, verbose_name="Bon de réception")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, verbose_name="Produit")
    quantity = models.IntegerField(validators=[MinValueValidator(1)], verbose_name="Quantité")
    unit_cost = models.DecimalField(max_digits=20, decimal_places=2, verbose_name="Coût unitaire")
    is_wholesale = models.BooleanField(default=True, verbose_name="Reçu en gros lot")
    total = models.DecimalField(max_digits=20, decimal_places=2, verbose_name="Total")

    class Meta:
        verbose_name = "Ligne de bon de réception"
        verbose_name_plural = "Lignes de bon de réception"

    def __str__(self):
        return f"{self.product.name} x {self.quantity}"

    def get_total(self):
        """Calcule le total de la ligne"""
        from decimal import Decimal, ROUND_HALF_UP
        total = self.quantity * self.unit_cost
        # Quantifier Ã  2 décimales
        return Decimal(str(total)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    def save(self, *args, **kwargs):
        self.total = self.get_total()
        super().save(*args, **kwargs)


class Payment(models.Model):
    """Paiement reçu pour une facture"""
    PAYMENT_METHODS = [
        ('cash', 'Espèces'),
        ('bank_transfer', 'Virement bancaire'),
        ('check', 'Chèque'),
        ('mobile_money', 'Mobile Money'),
        ('card', 'Carte bancaire'),
        ('other', 'Autre'),
    ]

    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, verbose_name="Facture")
    amount = models.DecimalField(max_digits=20, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))], verbose_name="Montant")
    payment_date = models.DateField(verbose_name="Date de paiement")
    payment_method = models.CharField(max_length=20, choices=PAYMENT_METHODS, default='cash', verbose_name="Mode de paiement")
    reference = models.CharField(max_length=100, blank=True, verbose_name="Référence")
    notes = models.TextField(blank=True, verbose_name="Notes")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name="Enregistré par")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Date d'enregistrement")

    class Meta:
        verbose_name = "Paiement"
        verbose_name_plural = "Paiements"
        ordering = ['-payment_date', '-created_at']

    def __str__(self):
        return f"Paiement de {self.amount} pour {self.invoice.invoice_number}"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        # Mettre Ã  jour le statut de la facture
        self.invoice.update_status()


