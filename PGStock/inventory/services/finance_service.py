from django.db.models import Sum
from decimal import Decimal
from ..models import Invoice, Expense, MonthlyProfitReport, PointOfSale
from sales.models import Order, OrderItem

class FinanceService:
    """Service pour gérer les calculs financiers et les rapports de profit"""

    @staticmethod
    def generate_monthly_report(month, year, point_of_sale):
        """Génère ou met à jour le rapport de profit pour un POS et un mois donné"""
        
        # 1. Calculer le total des ventes et du coût d'achat pour ce mois et ce POS
        # On ne prend que les factures payées
        invoices = Invoice.objects.filter(
            date_issued__month=month,
            date_issued__year=year,
            point_of_sale=point_of_sale,
            status__in=['paid', 'sent'] # Include 'sent' invoices
        )
        
        total_sales_brut = Decimal('0.00')
        total_discounts = Decimal('0.00')
        total_cogs = Decimal('0.00')
        total_net_profit = Decimal('0.00')
        
        for inv in invoices.prefetch_related('invoiceitem_set'):
            # Remise globale effective (plafonnée au sous-total, comme dans calculate_totals)
            total_discounts += min(inv.discount_amount, inv.subtotal)

            for item in inv.invoiceitem_set.all():
                # Ventes brutes = Qté x PU (avant toute remise)
                brut_line = Decimal(item.quantity) * item.unit_price
                total_sales_brut += brut_line

                # COGS avec le prix d'achat figé sur la ligne au moment de la vente
                total_cogs += Decimal(item.quantity) * item.purchase_price

                # Remise ligne = brut - total net de la ligne
                total_discounts += brut_line - item.total

            total_net_profit += inv.total_profit

        # Ventes POS / commandes : toute commande effective (stock déduit),
        # c'est-à-dire ni brouillon ni annulée.
        orders = Order.objects.filter(
            date_created__month=month,
            date_created__year=year,
            point_of_sale=point_of_sale,
        ).exclude(status__in=Order.NON_EFFECTIVE_STATUSES).prefetch_related('items')

        for order in orders:
            order_items = list(order.items.all())
            order_brut = Decimal('0.00')
            order_cost = Decimal('0.00')
            for item in order_items:
                brut_line = Decimal(item.quantity) * item.unit_price
                order_brut += brut_line
                # COGS avec le prix d'achat figé sur la ligne (gros = prix du colis)
                order_cost += item.get_cost()

            total_sales_brut += order_brut
            total_cogs += order_cost
            # Remises = remises lignes + remise globale effective
            total_discounts += order_brut - order.total_amount

            # Bénéfice de la commande = total net - coût d'achat
            total_net_profit += order.total_amount - order_cost


        # 2. Calculer le total des dépenses pour ce mois et ce POS
        expenses_total = Expense.objects.filter(
            date__month=month,
            date__year=year,
            point_of_sale=point_of_sale
        ).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')

        # 3. Créer ou mettre à jour le rapport
        report, created = MonthlyProfitReport.objects.get_or_create(
            month=month,
            year=year,
            point_of_sale=point_of_sale
        )
        
        report.total_sales_brut = total_sales_brut
        report.total_discounts = total_discounts
        report.total_cost_of_goods = total_cogs
        report.total_expenses = expenses_total
        
        # Use our new calculated profit
        report.gross_profit = total_net_profit
        report.net_interest = report.gross_profit - report.total_expenses
        report.save(update_fields=[
            'total_sales_brut', 
            'total_discounts', 
            'total_cost_of_goods', 
            'total_expenses', 
            'gross_profit', 
            'net_interest'
        ])
        
        return report

    @staticmethod
    def update_all_reports_for_month(month, year):
        """Met à jour les rapports de tous les POS pour un mois donné"""
        reports = []
        for pos in PointOfSale.objects.all():
            reports.append(FinanceService.generate_monthly_report(month, year, pos))
        return reports

    @staticmethod
    def recalculate_report_for_expense(expense):
        """Recalcule le rapport pour le mois et le POS d'une dépense spécifique"""
        if expense and expense.date and expense.point_of_sale:
            return FinanceService.generate_monthly_report(
                expense.date.month, 
                expense.date.year, 
                expense.point_of_sale
            )
        return None

    @staticmethod
    def recalculate_report_for_date(date, point_of_sale):
        """Recalcule le rapport pour une date et un POS spécifiques"""
        if date and point_of_sale:
            return FinanceService.generate_monthly_report(
                date.month,
                date.year,
                point_of_sale
            )
        return None

    @staticmethod
    def get_discount_analytics(month, year, point_of_sale=None):
        """
        Calcule les statistiques de remises pour un mois donné
        
        Args:
            month: Mois (1-12)
            year: Année
            point_of_sale: Point de vente optionnel (None = tous les POS)
            
        Returns:
            Dict avec les métriques:
            - gross_revenue: CA brut (avant remises)
            - net_revenue: CA net (après remises)
            - total_discounts: Total des remises accordées
            - discount_rate: Taux de remise moyen (%)
            - invoice_count: Nombre de factures
            - order_count: Nombre de commandes
            - payment_count: Nombre de paiements validés
            - by_point_of_sale: Liste des métriques par POS
        """
        from sales.models import Order
        from ..models import Payment
        
        # Filtrer les factures pour le mois/année
        invoice_filter = {
            'date_issued__month': month,
            'date_issued__year': year,
            'status__in': ['paid', 'sent']
        }
        if point_of_sale:
            invoice_filter['point_of_sale'] = point_of_sale
            
        invoices = Invoice.objects.filter(**invoice_filter)
        
        # Filtrer les commandes pour le mois/année
        order_filter = {
            'date_created__month': month,
            'date_created__year': year,
        }
        if point_of_sale:
            order_filter['point_of_sale'] = point_of_sale

        # Toute commande effective (ni brouillon ni annulée) est une vente
        orders = Order.objects.filter(**order_filter).exclude(status__in=Order.NON_EFFECTIVE_STATUSES)
        
        # Filtrer les paiements pour le mois/année
        payment_filter = {
            'payment_date__month': month,
            'payment_date__year': year,
        }
        if point_of_sale:
            payment_filter['invoice__point_of_sale'] = point_of_sale
            
        payments = Payment.objects.filter(**payment_filter)
        
        # Optimisation des requêtes
        invoices = invoices.prefetch_related('invoiceitem_set')
        orders = orders.prefetch_related('items')
        
        # Calculer les métriques pour les factures
        invoice_gross = Decimal('0.00')
        invoice_discounts = Decimal('0.00')
        invoice_net = Decimal('0.00')
        
        for inv in invoices:
            # Calculer le VRAI brut (avant remises lignes)
            inv_items_gross = Decimal('0.00')
            inv_items_discount = Decimal('0.00')
            
            for item in inv.invoiceitem_set.all():
                # Brut ligne = Qté * PU
                line_gross = Decimal(item.quantity) * item.unit_price
                inv_items_gross += line_gross
                
                # Remise ligne = Brut ligne - Total ligne (qui est net)
                inv_items_discount += (line_gross - item.total)
            
            invoice_gross += inv_items_gross
            # Total remises = Remises lignes + Remise globale effective (plafonnée)
            invoice_discounts += inv_items_discount + min(inv.discount_amount, inv.subtotal)
            invoice_net += inv.total_amount
        
        # Calculer les métriques pour les commandes
        order_gross = Decimal('0.00')
        order_discounts = Decimal('0.00')
        order_net = Decimal('0.00')
        
        for order in orders:
            # Calculer le VRAI brut (avant remises lignes)
            ord_items_gross = Decimal('0.00')
            ord_items_discount = Decimal('0.00')
            
            for item in order.items.all():
                # Brut ligne = Qté * PU
                line_gross = Decimal(item.quantity) * item.unit_price
                ord_items_gross += line_gross
                
                # Remise ligne = Brut ligne - Total ligne (qui est net)
                ord_items_discount += (line_gross - item.total_price)
                
            order_gross += ord_items_gross
            # Total remises = Remises lignes + Remise globale effective (plafonnée)
            order_discounts += ord_items_discount + min(order.discount, order.subtotal)
            order_net += order.total_amount
        
        # Totaux combinés
        total_gross = invoice_gross + order_gross
        total_discounts = invoice_discounts + order_discounts
        total_net = invoice_net + order_net
        
        # Calculer le taux de remise moyen
        discount_rate = Decimal('0.00')
        if total_gross > 0:
            discount_rate = (total_discounts / total_gross * 100).quantize(Decimal('0.01'))
        
        result = {
            'month': month,
            'year': year,
            'gross_revenue': float(total_gross),
            'net_revenue': float(total_net),
            'total_discounts': float(total_discounts),
            'discount_rate': float(discount_rate),
            'invoice_count': invoices.count(),
            'order_count': orders.count(),
            'payment_count': payments.count(),
        }
        
        # Si aucun POS spécifique, ajouter les détails par POS
        if not point_of_sale:
            by_pos = []
            for pos in PointOfSale.objects.filter(is_active=True):
                pos_data = FinanceService.get_discount_analytics(month, year, pos)
                if pos_data['gross_revenue'] > 0:  # Inclure seulement les POS avec des ventes
                    by_pos.append({
                        'point_of_sale_id': pos.id,
                        'point_of_sale_name': pos.name,
                        **pos_data
                    })
            result['by_point_of_sale'] = by_pos
        
        return result
