from django.db import models
from django.contrib.auth.models import User
from django.core.validators import MinValueValidator
from decimal import Decimal


class Category(models.Model):
    """Catégorie de produits"""
    name = models.CharField(max_length=100, unique=True, verbose_name="Nom")
    description = models.TextField(blank=True, verbose_name="Description")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Date de création")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Dernière modification")

    class Meta:
        verbose_name = "Catégorie"
        verbose_name_plural = "Catégories"
        ordering = ['name']

    def __str__(self):
        return self.name

    def get_product_count(self):
        """Retourne le nombre de produits dans cette catégorie"""
        return self.product_set.count()


class Supplier(models.Model):
    """Fournisseur"""
    name = models.CharField(max_length=200, unique=True, verbose_name="Nom")
    contact_person = models.CharField(max_length=200, blank=True, verbose_name="Personne de contact")
    email = models.EmailField(blank=True, verbose_name="Email")
    phone = models.CharField(max_length=20, blank=True, verbose_name="Téléphone")
    address = models.TextField(blank=True, verbose_name="Adresse")
    city = models.CharField(max_length=100, blank=True, verbose_name="Ville")
    country = models.CharField(max_length=100, default="RDC", verbose_name="Pays")
    notes = models.TextField(blank=True, verbose_name="Notes")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Date de création")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Dernière modification")

    class Meta:
        verbose_name = "Fournisseur"
        verbose_name_plural = "Fournisseurs"
        ordering = ['name']

    def __str__(self):
        return self.name

    def get_total_purchases(self):
        """Retourne le montant total des achats"""
        from django.db.models import Sum
        total = self.receipt_set.aggregate(total=Sum('total_amount'))['total']
        return total or Decimal('0.00')


class Client(models.Model):
    """Client"""
    CLIENT_TYPES = [
        ('individual', 'Particulier'),
        ('company', 'Entreprise'),
    ]
    
    name = models.CharField(max_length=200, verbose_name="Nom")
    client_type = models.CharField(max_length=20, choices=CLIENT_TYPES, default='individual', verbose_name="Type")
    contact_person = models.CharField(max_length=200, blank=True, verbose_name="Personne de contact")
    email = models.EmailField(blank=True, verbose_name="Email")
    phone = models.CharField(max_length=20, blank=True, verbose_name="Téléphone")
    address = models.TextField(blank=True, verbose_name="Adresse")
    city = models.CharField(max_length=100, blank=True, verbose_name="Ville")
    tax_id = models.CharField(max_length=50, blank=True, verbose_name="Numéro fiscal")
    notes = models.TextField(blank=True, verbose_name="Notes")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Date de création")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Dernière modification")

    class Meta:
        verbose_name = "Client"
        verbose_name_plural = "Clients"
        ordering = ['name']

    def __str__(self):
        return self.name

    def get_total_purchases(self):
        """Retourne le montant total des achats"""
        from django.db.models import Sum
        total = self.invoice_set.filter(status='paid').aggregate(total=Sum('total_amount'))['total']
        return total or Decimal('0.00')


class Product(models.Model):
    """Produit en stock"""
    name = models.CharField(max_length=200, verbose_name="Nom du produit")
    sku = models.CharField(max_length=50, unique=True, verbose_name="Code SKU")
    description = models.TextField(blank=True, verbose_name="Description")
    category = models.ForeignKey(Category, on_delete=models.PROTECT, verbose_name="Catégorie")
    supplier = models.ForeignKey(Supplier, on_delete=models.SET_NULL, null=True, blank=True, verbose_name="Fournisseur")
    purchase_price = models.DecimalField(
        max_digits=10, 
        decimal_places=2, 
        default=0, 
        verbose_name="Prix d'achat"
    )
    margin = models.DecimalField(
        max_digits=10, 
        decimal_places=2, 
        default=0, 
        verbose_name="Marge bénéficiaire",
        help_text="Marge bénéficiaire en montant (GNF)"
    )
    selling_price = models.DecimalField(
        max_digits=10, 
        decimal_places=2, 
        validators=[MinValueValidator(Decimal('0.01'))],
        verbose_name="Prix de vente (Détail)",
        help_text="Prix de vente unitaire au détail"
    )
    
    # --- Champs pour la vente en gros ---
    # Conditionnements standards du dépôt de boissons. Le nombre d'unités est
    # fixé automatiquement pour les types connus ; 'other' permet une saisie libre.
    PACKAGING_UNITS = {
        'unit': 1,     # Vendu uniquement à l'unité
        'carton': 12,  # 1 carton = 12 bouteilles
        'crate': 24,   # 1 casier (ex : Guilux) = 24 bouteilles
        'pack': 12,    # 1 paquet de jus = 12 canettes
    }
    PACKAGING_TYPES = [
        ('unit', "Unité seule"),
        ('carton', "Carton (12 bouteilles)"),
        ('crate', "Casier (24 bouteilles)"),
        ('pack', "Paquet (12 canettes)"),
        ('other', "Autre (saisie libre)"),
    ]
    packaging_type = models.CharField(
        max_length=20,
        choices=PACKAGING_TYPES,
        default='other',
        verbose_name="Type de conditionnement",
        help_text="Carton = 12, Casier = 24, Paquet = 12. 'Autre' pour un nombre d'unités libre."
    )
    units_per_box = models.PositiveIntegerField(
        default=1, 
        verbose_name="Unités par colis/casier/carton",
        help_text="Nombre d'articles dans un colis, casier ou carton"
    )
    wholesale_purchase_price = models.DecimalField(
        max_digits=12, 
        decimal_places=2, 
        default=0, 
        verbose_name="Prix d'achat (Gros)"
    )
    wholesale_margin = models.DecimalField(
        max_digits=12, 
        decimal_places=2, 
        default=0, 
        verbose_name="Marge (Gros)"
    )
    wholesale_selling_price = models.DecimalField(
        max_digits=12, 
        decimal_places=2, 
        default=0, 
        verbose_name="Prix de vente (Gros)"
    )
    # ------------------------------------
    reorder_level = models.IntegerField(
        default=5, 
        validators=[MinValueValidator(0)],
        verbose_name="Seuil de réapprovisionnement",
        help_text="Le stock est considéré comme faible en dessous de ce seuil"
    )
    image = models.ImageField(upload_to='products/', blank=True, null=True, verbose_name="Image")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Date de création")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Dernière modification")

    class Meta:
        verbose_name = "Produit"
        verbose_name_plural = "Produits"
        ordering = ['name']
        indexes = [
            models.Index(fields=['name']),
            models.Index(fields=['sku']),
            models.Index(fields=['category', 'name']),
        ]

    def __str__(self):
        return f"{self.name} ({self.sku})"

    def generate_unique_sku(self):
        """Génère un SKU unique basé sur la catégorie"""
        if not self.category:
            return None
            
        # 1. Extraire le préfixe (3 premières lettres de la catégorie, nettoyées)
        import re
        prefix = re.sub(r'[^A-Z]', '', self.category.name.upper())[:3]
        if len(prefix) < 3:
            # Compléter si le nom est trop court ou sans lettres
            prefix = (prefix + "PRD")[:3]
            
        # 2. Trouver le prochain numéro séquentiel
        # On compte les produits existants dans cette catégorie pour avoir une base
        base_count = Product.objects.filter(category=self.category).count()
        sequence = base_count + 1
        
        while True:
            new_sku = f"{prefix}-{sequence:04d}"
            # Vérifier l'unicité
            if not Product.objects.filter(sku=new_sku).exists():
                return new_sku
            sequence += 1

    def save(self, *args, **kwargs):
        # Génération automatique du SKU si vide
        if not self.sku:
            self.sku = self.generate_unique_sku()

        # Le conditionnement standard impose le nombre d'unités par colis
        if self.packaging_type in self.PACKAGING_UNITS:
            self.units_per_box = self.PACKAGING_UNITS[self.packaging_type]
            
        # Logique de calcul automatique des prix (Bidirectionnel)
        from decimal import Decimal
        
        # Ensure prices are Decimal
        # DecimalField already stores values as Decimal, but this ensures consistency
        # and handles potential None values by converting them to Decimal('0') for calculations.
        pp = self.purchase_price if self.purchase_price is not None else Decimal('0')
        sp = self.selling_price if self.selling_price is not None else Decimal('0')
        
        if sp > Decimal('0'):  # Détail : la marge découle toujours des deux prix
            self.margin = (sp - pp).quantize(Decimal('0.01'))
        elif pp > Decimal('0') and self.margin:
            self.selling_price = (pp + self.margin).quantize(Decimal('0.01'))

        # Calculs pour le gros
        w_pp = self.wholesale_purchase_price or (pp * self.units_per_box)
        w_sp = self.wholesale_selling_price
        
        if w_pp > Decimal('0'):
            if w_sp > Decimal('0'):
                self.wholesale_margin = (w_sp - w_pp).quantize(Decimal('0.01'))
            elif self.wholesale_margin:
                self.wholesale_selling_price = (w_pp + self.wholesale_margin).quantize(Decimal('0.01'))
            elif not w_sp: # Par défaut, si rien n'est saisi, utiliser PUA gros * (1 + marge detail %)
                # Ou simplement utiliser le prix de detail * unites si pas de config spécifique
                self.wholesale_selling_price = (self.selling_price * self.units_per_box).quantize(Decimal('0.01'))
                self.wholesale_margin = (self.wholesale_selling_price - w_pp).quantize(Decimal('0.01'))
        
        self.wholesale_purchase_price = w_pp
        
        super().save(*args, **kwargs)

    def get_wholesale_price_errors(self):
        """
        Contrôle de cohérence des prix de gros (prix d'un colis entier).
        Un colis de plusieurs unités ne peut pas coûter moins cher qu'une seule unité :
        c'est le signe qu'un prix unitaire a été saisi dans un champ « gros ».
        Retourne un dict {champ: message}.
        """
        errors = {}
        units = self.units_per_box or 1
        if units <= 1:
            return errors
        checks = [
            ('wholesale_purchase_price', self.wholesale_purchase_price, self.purchase_price, "d'achat"),
            ('wholesale_selling_price', self.wholesale_selling_price, self.selling_price, "de vente"),
        ]
        for field, box_price, unit_price, label in checks:
            box_price = Decimal(str(box_price or 0))
            unit_price = Decimal(str(unit_price or 0))
            if box_price > 0 and unit_price > 0 and box_price < unit_price:
                errors[field] = (
                    f"Le prix {label} en gros ({box_price}) est le prix d'un colis de {units} unités : "
                    f"il ne peut pas être inférieur au prix d'une seule unité ({unit_price}). "
                    f"Prix de référence : {unit_price * units} ({units} x {unit_price})."
                )
        return errors

    def get_total_stock_quantity(self):
        """Retourne la quantité totale en stock sur tous les points de vente"""
        from django.db.models import Sum
        total = self.inventory_set.aggregate(total=Sum('quantity'))['total']
        return total or 0

    def get_profit(self):
        """Retourne le bénéfice unitaire (Prix de vente - Prix d'achat)"""
        if self.selling_price and self.purchase_price:
            return self.selling_price - self.purchase_price
        return Decimal('0.00')

    def get_inventory(self):
        """
        OBSOLÃˆTE: Méthode conservée pour compatibilité mais dépréciée.
        Retourne le premier inventaire trouvé ou None.
        Pour le multi-magasin, utilisez inventory_set.all() ou get_total_stock_quantity().
        """
        return self.inventory_set.first()

    def get_stock_status(self):
        """Retourne le statut du stock global"""
        total_quantity = self.get_total_stock_quantity()
        
        if total_quantity == 0:
            return 'out_of_stock'
        elif total_quantity <= self.reorder_level:
            return 'low_stock'
        else:
            return 'in_stock'

    def get_analysis_data(self):
        """Retourne les données d'analyse (Colis, Unités, Analyse) pour le stock global"""
        total_quantity = self.get_total_stock_quantity()
        if self.units_per_box > 1:
            colis = total_quantity // self.units_per_box
            unites = total_quantity % self.units_per_box
            analysis = f"{colis} Colis, {unites} Unité(s)"
        else:
            colis = 0
            unites = total_quantity
            analysis = f"{total_quantity} Unité(s)"
        return {
            'colis': colis,
            'unites': unites,
            'analysis': analysis
        }


class PointOfSale(models.Model):
    """Point de vente / Magasin"""
    name = models.CharField(max_length=200, unique=True, verbose_name="Nom du point de vente")
    code = models.CharField(max_length=20, unique=True, verbose_name="Code")
    address = models.TextField(blank=True, verbose_name="Adresse")
    city = models.CharField(max_length=100, blank=True, verbose_name="Ville")
    phone = models.CharField(max_length=20, blank=True, verbose_name="Téléphone")
    manager = models.ForeignKey(
        User, 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True,
        verbose_name="Responsable"
    )
    manager_name = models.CharField(max_length=200, blank=True, verbose_name="Nom du Gérant (Texte)")
    is_active = models.BooleanField(default=True, verbose_name="Actif")
    is_warehouse = models.BooleanField(
        default=False, 
        verbose_name="Est un entrepôt",
        help_text="Cocher si c'est un entrepôt central plutôt qu'un point de vente"
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Date de création")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Dernière modification")
    
    class Meta:
        verbose_name = "Point de vente"
        verbose_name_plural = "Points de vente"
        ordering = ['name']
        indexes = [
            models.Index(fields=['code']),
            models.Index(fields=['is_active']),
        ]
    
    def __str__(self):
        return f"{self.name} ({self.code})"
    
    def get_total_inventory_value(self):
        """Calcule la valeur totale du stock dans ce point de vente"""
        from django.db.models import Sum, F
        total = self.inventory_set.aggregate(
            total=Sum(F('quantity') * F('product__selling_price'))
        )['total']
        return total or Decimal('0.00')
    
    def get_product_count(self):
        """Retourne le nombre de produits différents en stock"""
        return self.inventory_set.filter(quantity__gt=0).count()


