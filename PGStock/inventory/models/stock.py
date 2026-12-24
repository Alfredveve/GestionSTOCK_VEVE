from django.db import models
from django.contrib.auth.models import User
from django.core.validators import MinValueValidator
from decimal import Decimal
from .catalog import PointOfSale, Product

class Inventory(models.Model):
    """Inventaire des produits par point de vente"""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, verbose_name="Produit")
    point_of_sale = models.ForeignKey(
        PointOfSale, 
        on_delete=models.CASCADE, 
        verbose_name="Point de vente"
    )
    quantity = models.IntegerField(default=0, validators=[MinValueValidator(0)], verbose_name="Quantité")
    reorder_level = models.IntegerField(
        default=10, 
        validators=[MinValueValidator(0)],
        verbose_name="Seuil de réapprovisionnement"
    )
    location = models.CharField(max_length=100, blank=True, verbose_name="Emplacement")
    last_updated = models.DateTimeField(auto_now=True, verbose_name="Dernière mise Ã  jour")

    class Meta:
        verbose_name = "Inventaire"
        verbose_name_plural = "Inventaires"
        unique_together = [['product', 'point_of_sale']]  # Un produit unique par POS
        indexes = [
            models.Index(fields=['product', 'point_of_sale']),
            models.Index(fields=['point_of_sale']),
        ]

    def __str__(self):
        return f"{self.product.name} @ {self.point_of_sale.code} - {self.quantity} unités"
    
    @classmethod
    def get_total_stock(cls, product):
        """Retourne le stock total d'un produit sur tous les points de vente"""
        from django.db.models import Sum
        total = cls.objects.filter(product=product).aggregate(total=Sum('quantity'))['total']
        return total or 0

    def get_quantity_display(self):
        """Retourne la quantité formatée en Colis/Unités"""
        if self.product.units_per_box > 1:
            colis = self.quantity // self.product.units_per_box
            unites = self.quantity % self.product.units_per_box
            return f"{colis} Colis, {unites} Unité(s)"
        return f"{self.quantity} Unité(s)"

    def get_status(self):
        """Retourne le statut du stock (in_stock, low_stock, out_of_stock)"""
        if self.quantity == 0:
            return 'out_of_stock'
        elif self.quantity <= self.reorder_level:
            return 'low_stock'
        else:
            return 'in_stock'

    def get_status_display(self):
        """Retourne le libellé du statut"""
        status = self.get_status()
        status_map = {
            'in_stock': 'En stock',
            'low_stock': 'Stock faible',
            'out_of_stock': 'Rupture de stock'
        }
        return status_map.get(status, 'Inconnu')

    def is_low_stock(self):
        """Vérifie si le stock est faible"""
        return self.quantity <= self.reorder_level and self.quantity > 0

    def is_out_of_stock(self):
        """Vérifie si le stock est épuisé"""
        return self.quantity == 0

    def get_analysis_data(self):
        """Retourne les données d'analyse (Colis, Unités, Analyse) pour cet inventaire"""
        if self.product.units_per_box > 1:
            colis = self.quantity // self.product.units_per_box
            unites = self.quantity % self.product.units_per_box
            analysis = f"{colis} Colis, {unites} Unité(s)"
        else:
            colis = 0
            unites = self.quantity
            analysis = f"{self.quantity} Unité(s)"
        return {
            'colis': colis,
            'unites': unites,
            'analysis': analysis
        }



import logging
logger = logging.getLogger(__name__)

class StockMovement(models.Model):

    """Mouvement de stock (Entrée/Sortie/Ajustement/Transfert)"""
    MOVEMENT_TYPES = [
        ('entry', 'Entrée'),
        ('exit', 'Sortie'),
        ('adjustment', 'Ajustement'),
        ('transfer', 'Transfert'),
        ('return', 'Retour'),
        ('defective', 'Défectueux'),
    ]

    product = models.ForeignKey(Product, on_delete=models.CASCADE, verbose_name="Produit")
    movement_type = models.CharField(max_length=20, choices=MOVEMENT_TYPES, verbose_name="Type de mouvement")
    quantity = models.IntegerField(validators=[MinValueValidator(1)], verbose_name="Quantité")
    is_wholesale = models.BooleanField(default=False, verbose_name="En gros lot")
    
    # Point de vente source et destination
    from_point_of_sale = models.ForeignKey(
        PointOfSale,
        on_delete=models.CASCADE,
        related_name='outgoing_movements',
        verbose_name="De (Point de vente)",
        help_text="Point de vente d'origine (pour sorties et transferts)"
    )
    to_point_of_sale = models.ForeignKey(
        PointOfSale,
        on_delete=models.CASCADE,
        related_name='incoming_movements',
        null=True,
        blank=True,
        verbose_name="Vers (Point de vente)",
        help_text="Point de vente de destination (pour transferts uniquement)"
    )
    
    reference = models.CharField(max_length=100, blank=True, verbose_name="Référence")
    notes = models.TextField(blank=True, verbose_name="Notes")
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name="Utilisateur")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Date du mouvement")

    class Meta:
        verbose_name = "Mouvement de stock"
        verbose_name_plural = "Mouvements de stock"
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['product', 'from_point_of_sale']),
            models.Index(fields=['movement_type', 'created_at']),
        ]

    def __str__(self):
        if self.movement_type == 'transfer' and self.to_point_of_sale:
            return f"Transfert: {self.product.name} ({self.quantity}) - {self.from_point_of_sale.code} â†’ {self.to_point_of_sale.code}"
        return f"{self.get_movement_type_display()} - {self.product.name} ({self.quantity}) @ {self.from_point_of_sale.code}"
    
    def clean(self):
        """Validation des mouvements de stock multi-points de vente"""
        from django.core.exceptions import ValidationError
        
        # Vérifier que les champs requis sont présents
        # Note: On utilise product_id pour éviter RelatedObjectDoesNotExist si le produit n'est pas encore défini
        if not hasattr(self, 'product_id') or not self.product_id or not self.movement_type or self.quantity is None or not self.from_point_of_sale_id:
            return  # Laisser Django gérer la validation des champs requis
        
        # Pour les transferts, vérifier que to_point_of_sale est défini
        if self.movement_type == 'transfer':
            if not self.to_point_of_sale:
                raise ValidationError("Un point de vente de destination est requis pour les transferts.")
            if self.from_point_of_sale == self.to_point_of_sale:
                raise ValidationError("Impossible de transférer vers le même point de vente.")
        
        # Pour les sorties, vérifier le stock minimum par point de vente
        if self.movement_type in ['exit', 'transfer', 'defective']:
            try:
                inventory = Inventory.objects.get(
                    product=self.product,
                    point_of_sale=self.from_point_of_sale
                )
                
                # Gérer le cas oÃ¹ quantity ou reorder_level pourrait être None
                current_quantity = inventory.quantity if inventory.quantity is not None else 0
                min_quantity = inventory.reorder_level if inventory.reorder_level is not None else 0
                
                # La quantité d'un mouvement en gros est exprimée en colis :
                # on la convertit en unités avant de la comparer au stock.
                stock_after_movement = current_quantity - self.get_unit_quantity()
                
                # [FIX] Autoriser les corrections/annulations même si en dessous du stock minimum
                is_correction = self.notes and ("Correction" in self.notes or "Annulation" in self.notes)
                
                if stock_after_movement < min_quantity and not is_correction:
                    # Formatter les stocks pour l'affichage
                    def format_qty(qty, product):
                        if product.units_per_box > 1:
                            colis = qty // product.units_per_box
                            unites = qty % product.units_per_box
                            return f"{colis} Colis, {unites} Unité(s) ({qty} total)"
                        return f"{qty} Unité(s)"

                    raise ValidationError(
                        f"âŒ Opération refusée au {self.from_point_of_sale.code}: "
                        f"Cette sortie ramènerait le stock Ã  {format_qty(stock_after_movement, self.product)}, "
                        f"en dessous du stock minimum requis de {format_qty(min_quantity, self.product)}. "
                        f"Stock actuel : {format_qty(current_quantity, self.product)}. "
                        f"Quantité maximum autorisée Ã  sortir : {format_qty(max(0, current_quantity - min_quantity), self.product)}."
                    )
            except Inventory.DoesNotExist:
                raise ValidationError(
                    f"âŒ Impossible de faire une sortie : aucun inventaire existant pour "
                    f"le produit '{self.product.name}' au point de vente '{self.from_point_of_sale.code}'."
                )

    def get_unit_quantity(self):
        """Quantité réelle du mouvement en unités (colis x unités par colis si en gros)."""
        if self.is_wholesale:
            return self.quantity * self.product.units_per_box
        return self.quantity

    def save(self, *args, **kwargs):
        """Mise Ã  jour automatique de l'inventaire multi-points de vente"""
        # Valider avant de sauvegarder
        if not kwargs.pop('skip_validation', False):
            self.clean()
        
        is_new = self.pk is None
        
        # Empêcher la modification des mouvements existants
        if not is_new:
            # On autorise uniquement la modification de certains champs non critiques si nécessaire (ex: notes)
            # Mais pour la cohérence stricte, on bloque tout pour l'instant.
            # Sauf si on passe un flag spécial (pour les admins/devs si besoin urgent)
            if not kwargs.pop('force_update', False):
                from django.core.exceptions import ValidationError
                raise ValidationError("Les mouvements de stock ne peuvent pas être modifiés une fois créés. Créez un mouvement de correction Ã  la place.")
        
        # Les entrées manuelles sont saisies en colis (demande utilisateur).
        # Les entrées automatiques (bons de réception, services) précisent elles-mêmes
        # l'unité via _explicit_wholesale, sinon une ligne reçue à l'unité serait
        # multipliée par units_per_box (et son annulation deviendrait incohérente).
        if is_new and self.movement_type == 'entry' and not getattr(self, '_explicit_wholesale', False):
            self.is_wholesale = True

        super().save(*args, **kwargs)
        
        if is_new:
            # Mise Ã  jour de l'inventaire au point de vente source
            inventory_from, created = Inventory.objects.get_or_create(
                product=self.product,
                point_of_sale=self.from_point_of_sale,
                defaults={'quantity': 0}
            )
            
            # Calculer la quantité réelle en unités
            actual_move_qty = self.get_unit_quantity()
                
            # Logique selon le type de mouvement
            if self.movement_type == 'entry':
                inventory_from.quantity += actual_move_qty
                
            elif self.movement_type in ['exit', 'defective']:
                inventory_from.quantity = max(0, inventory_from.quantity - actual_move_qty)
                
            elif self.movement_type == 'transfer':
                # Diminuer le stock du point de vente source
                inventory_from.quantity = max(0, inventory_from.quantity - actual_move_qty)
                
                # Augmenter le stock du point de vente destination
                if self.to_point_of_sale:
                    inventory_to, created = Inventory.objects.get_or_create(
                        product=self.product,
                        point_of_sale=self.to_point_of_sale,
                        defaults={'quantity': 0}
                    )
                    inventory_to.quantity += actual_move_qty
                    inventory_to.save()
                
            elif self.movement_type == 'return':
                inventory_from.quantity += actual_move_qty
                
            elif self.movement_type == 'adjustment':
                inventory_from.quantity = actual_move_qty
            
            inventory_from.save()
            
            logger.info(
                f"STOCK UPDATE: Product {self.product.name} ({self.product.sku}) "
                f"Action {self.movement_type} Quantity {self.quantity} "
                f"({'Gros' if self.is_wholesale else 'Détail'}) "
                f"at {self.from_point_of_sale.name}. "
                f"New Stock Level: {inventory_from.quantity}"
            )


    def delete(self, *args, **kwargs):
        from django.core.exceptions import ValidationError
        if not kwargs.pop('force_delete', False):
            raise ValidationError("Les mouvements de stock ne peuvent pas être supprimés. Créez un mouvement de correction Ã  la place.")
        super().delete(*args, **kwargs)


