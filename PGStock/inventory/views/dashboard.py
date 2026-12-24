from rest_framework import viewsets, filters, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from django.contrib.auth.models import User
from ..models import Category, Supplier, Product, Inventory, StockMovement, Invoice, Receipt, Payment, Expense, MonthlyProfitReport, Quote, Client, PointOfSale, ExpenseCategory, Settings, Notification
from ..excel_utils import export_to_excel
from ..services.import_service import ProductImportService
from ..pdf_utils import export_to_pdf
from django.db import transaction
from decimal import Decimal
from ..serializers import (
    CategorySerializer, SupplierSerializer, ProductSerializer, 
    InventorySerializer, StockMovementSerializer, InvoiceSerializer,
    ReceiptSerializer, PaymentSerializer, ExpenseSerializer, MonthlyProfitReportSerializer,
    QuoteSerializer, ClientSerializer, PointOfSaleSerializer, ExpenseCategorySerializer,
    SettingsSerializer, NotificationSerializer, UserSerializer
)

from ..renderers import PDFRenderer
from django.db.models import F, Sum, Count, Value, DecimalField
from django.db.models.functions import Coalesce

class DashboardView(viewsets.ViewSet):
    """Vue pour les statistiques du tableau de bord"""
    permission_classes = [permissions.IsAuthenticated]

    def list(self, request):
        from django.utils import timezone
        from django.db.models import Sum, F
        from sales.models import Order, OrderItem
        from django.db.models.functions import TruncDate
        from ..models import Expense
        from datetime import datetime, timedelta
        
        today = timezone.now().date()
        
        # Parse Pagination Params
        def get_page(param_name):
            try:
                return max(1, int(request.query_params.get(param_name, 1)))
            except (ValueError, TypeError):
                return 1

        p_low = get_page('p_low')
        p_move = get_page('p_move')
        p_ret = get_page('p_ret')
        p_def = get_page('p_def')
        p_rem = get_page('p_rem')
        page_size = 20

        # Parse Date Params
        start_date_param = request.query_params.get('start_date')
        end_date_param = request.query_params.get('end_date')
        
        start_date = None
        end_date = None
        
        if start_date_param and end_date_param:
            try:
                start_date = datetime.strptime(start_date_param, '%Y-%m-%d').date()
                end_date = datetime.strptime(end_date_param, '%Y-%m-%d').date()
            except ValueError:
                pass
        
        # 1. KPI Cards Data
        # -----------------
        
        # Seules les ventes effectives comptent (les brouillons et commandes
        # annulées n'ont pas déduit de stock et ne sont pas du chiffre d'affaires)
        sales_orders = Order.objects.exclude(status__in=Order.NON_EFFECTIVE_STATUSES)
        sales_items = OrderItem.objects.exclude(order__status__in=Order.NON_EFFECTIVE_STATUSES)

        # Ventes du jour (Always Today)
        today_orders = sales_orders.filter(date_created__date=today)
        today_sales_count = today_orders.count()
        today_revenue = today_orders.aggregate(total=Sum('total_amount'))['total'] or 0
        
        # Ventes totales (Global)
        total_sales_value = sales_orders.aggregate(total=Sum('total_amount'))['total'] or 0
        
        # Commandes en attente (Pending)
        pending_orders_count = Order.objects.filter(status='pending').count()
        
        # Nombre total de produits
        total_products_count = Product.objects.count()

        # Valeur totale du stock
        # Somme de (quantité * prix_achat) pour tous les inventaires
        total_stock_value = Inventory.objects.aggregate(
            total_value=Sum(F('quantity') * F('product__purchase_price'))
        )['total_value'] or 0
        
        # Stock bas (Count)
        low_stock_count = Inventory.objects.filter(quantity__lte=F('reorder_level')).count()
        low_stock_products = []
        
        # 2. Lists Data
        # -------------
        
        # Produits en stock faible (Tableau)
        low_stock_qs = Inventory.objects.filter(quantity__lte=F('reorder_level')).select_related('product', 'point_of_sale')
        low_stock_count_total = low_stock_qs.count()
        low_stock_inventories = low_stock_qs[(p_low-1)*page_size : p_low*page_size]
        
        low_stock_results = []
        for inv in low_stock_inventories:
            low_stock_results.append({
                "id": inv.product.id,
                "name": inv.product.name,
                "quantity": inv.quantity,
                "threshold": inv.reorder_level,
                "pos_name": inv.point_of_sale.name,
                "image": inv.product.image.url if inv.product.image else None
            })
        
        low_stock_products = {
            "results": low_stock_results,
            "count": low_stock_count_total,
            "page": p_low,
            "total_pages": (low_stock_count_total + page_size - 1) // page_size
        }

        # Derniers mouvements de stock (Tableau)
        movements_qs = StockMovement.objects.select_related('product', 'from_point_of_sale', 'to_point_of_sale').all()
        movements_count_total = movements_qs.count()
        latest_movements = movements_qs.order_by('-created_at')[(p_move-1)*page_size : p_move*page_size]
        
        movements_results = []
        for move in latest_movements:
            movements_results.append({
                "id": move.id,
                "date": move.created_at,
                "product": move.product.name,
                "type": move.get_movement_type_display(),
                "quantity": move.quantity,
                "pos_name": move.from_point_of_sale.name,
                "target_pos_name": move.to_point_of_sale.name if move.to_point_of_sale else None,
                "is_wholesale": move.is_wholesale
            })
        
        latest_stock_movements = {
            "results": movements_results,
            "count": movements_count_total,
            "page": p_move,
            "total_pages": (movements_count_total + page_size - 1) // page_size
        }

        # Produits retournés (Tableau)
        returns_qs = StockMovement.objects.filter(movement_type='return').select_related('product', 'from_point_of_sale')
        returns_count_total = returns_qs.count()
        returns = returns_qs.order_by('-created_at')[(p_ret-1)*page_size : p_ret*page_size]
        
        returned_results = [{
            "id": m.id,
            "date": m.created_at,
            "product": m.product.name,
            "quantity": m.quantity,
            "pos_name": m.from_point_of_sale.name
        } for m in returns]

        returned_products = {
            "results": returned_results,
            "count": returns_count_total,
            "page": p_ret,
            "total_pages": (returns_count_total + page_size - 1) // page_size
        }
        
        # Produits défectueux (Tableau)
        defective_qs = StockMovement.objects.filter(movement_type='defective').select_related('product', 'from_point_of_sale')
        defective_count_total = defective_qs.count()
        defective = defective_qs.order_by('-created_at')[(p_def-1)*page_size : p_def*page_size]
        
        defective_results = [{
            "id": m.id,
            "date": m.created_at,
            "product": m.product.name,
            "quantity": m.quantity,
            "pos_name": m.from_point_of_sale.name
        } for m in defective]

        defective_products = {
            "results": defective_results,
            "count": defective_count_total,
            "page": p_def,
            "total_pages": (defective_count_total + page_size - 1) // page_size
        }
        
        # Produits restants (Tableau)
        remaining_qs = Inventory.objects.filter(quantity__gt=0).select_related('product', 'point_of_sale')
        remaining_count_total = remaining_qs.count()
        remaining_inventories = remaining_qs.order_by('product__name')[(p_rem-1)*page_size : p_rem*page_size]
        
        remaining_results = []
        for inv in remaining_inventories:
            remaining_results.append({
                "id": inv.id,
                "product": inv.product.name,
                "quantity": inv.quantity,
                "amount": float(inv.quantity * inv.product.purchase_price),
                "pos_name": inv.point_of_sale.name
            })
            
        remaining_products = {
            "results": remaining_results,
            "count": remaining_count_total,
            "page": p_rem,
            "total_pages": (remaining_count_total + page_size - 1) // page_size
        }


        # 3. Charts & Financial Data
        # --------------------------

        # Determine Date Range for financials
        if start_date and end_date:
            period_start = start_date
            period_end = end_date
            history_start = start_date
            history_end = end_date
        else:
            # Default: Current Month for totals, Last 30 days for history graph
            period_start = today.replace(day=1)
            period_end = today
            history_start = today - timedelta(days=30)
            history_end = today

        # Revenu sur la période
        period_orders = sales_orders.filter(date_created__date__gte=period_start, date_created__date__lte=period_end)
        monthly_revenue = period_orders.aggregate(total=Sum('total_amount'))['total'] or 0

        # Coût d'achat des marchandises vendues sur la période (prix figés sur les lignes)
        period_cogs = sales_items.filter(
            order__date_created__date__gte=period_start, order__date_created__date__lte=period_end
        ).aggregate(total=Sum(F('quantity') * F('purchase_price')))['total'] or 0
        
        # Dépenses sur la période
        period_expenses = Expense.objects.filter(date__gte=period_start, date__lte=period_end)
        monthly_expenses = period_expenses.aggregate(total=Sum('amount'))['total'] or 0
        
        # Profit net = CA net - coût d'achat des ventes - dépenses
        # (avant correction, le coût d'achat n'était pas déduit : le profit était surévalué)
        gross_profit = float(monthly_revenue) - float(period_cogs)
        estimated_profit = gross_profit - float(monthly_expenses)

        # Historique (Graphique)
        history_results = self._get_history_data(request)
        monthly_history = history_results['monthly_list']
        
        # Évolution des mouvements de stock (Entrées vs Sorties - Période ou 7 jours défaut)
        movement_start = start_date if start_date else (today - timedelta(days=7))
        movement_end = end_date if end_date else today
        
        movements_stats = (
            StockMovement.objects
            .filter(created_at__date__range=[movement_start, movement_end])
            .annotate(day=TruncDate('created_at'))
            .values('day', 'movement_type', 'is_wholesale', 'product__units_per_box')
            .annotate(total_qty=Sum('quantity'))
            .order_by('day')
        )
        
        # Une seule requête agrégée au lieu de deux requêtes par jour
        entry_types = {'entry', 'return', 'adjustment'}
        exit_types = {'exit', 'defective', 'transfer'}
        daily_totals = {}
        for row in movements_stats:
            entries, exits = daily_totals.get(row['day'], (0, 0))
            # Les mouvements en gros sont en colis : conversion en unités
            qty = row['total_qty'] or 0
            if row['is_wholesale']:
                qty *= (row['product__units_per_box'] or 1)
            if row['movement_type'] in entry_types:
                entries += qty
            elif row['movement_type'] in exit_types:
                exits += qty
            daily_totals[row['day']] = (entries, exits)

        stock_movement_evolution = []
        current_date_loop = movement_start
        
        while current_date_loop <= movement_end:
            in_qty, out_qty = daily_totals.get(current_date_loop, (0, 0))
            stock_movement_evolution.append({
                "name": current_date_loop.strftime('%d %b'),
                "entries": in_qty,
                "exits": out_qty
            })
            current_date_loop += timedelta(days=1)


        # Répartition des stocks par catégorie (Pie Chart)
        category_stats = (
             Inventory.objects
             .values('product__category__name')
             .annotate(value=Sum(F('quantity') * F('product__purchase_price')))
             .order_by('-value')
         )
        
        stock_distribution_by_category = []
        for stat in category_stats:
             if stat['value'] and stat['value'] > 0:
                stock_distribution_by_category.append({
                    "name": stat['product__category__name'],
                    "value": float(stat['value'])
                })

        # Top Selling Products (NEW)
        # Based on revenue in the selected period (or default 30 days history period)
        top_selling_qs = (
            sales_items
            .filter(order__date_created__date__range=[history_start, history_end])
            .values('product__name')
            .annotate(value=Sum('total_price'), quantity=Sum('quantity'))
            .order_by('-value')[:5]
        )
        
        top_selling_products = []
        for item in top_selling_qs:
            top_selling_products.append({
                "name": item['product__name'],
                "value": float(item['value']),
                "quantity": item['quantity']
            })

        # Activités récentes
        recent_orders = Order.objects.select_related('client').order_by('-date_created')[:5]
        recent_activities = []
        for order in recent_orders:
            recent_activities.append({
                "id": order.id,
                "type": "sale",
                "reference": order.order_number,
                "amount": float(order.total_amount),
                "date": order.date_created,
                "description": f"Vente #{order.order_number}"
            })
        
        return Response({
            # KPIs
            "today_sales": float(today_revenue),
            "today_orders": today_sales_count,
            "low_stock_count": low_stock_count,
            "monthly_revenue": float(monthly_revenue),
            "monthly_expenses": float(monthly_expenses),
            "monthly_cogs": float(period_cogs),
            "gross_profit": float(gross_profit),
            "net_profit": float(estimated_profit),
            "total_sales_value": float(total_sales_value),
            "total_revenue": float(total_sales_value),  # Alias for frontend reports
            "pending_orders_count": pending_orders_count,
            "total_products_count": total_products_count,
            "total_stock_value": float(total_stock_value),
            
            # Lists
            "low_stock_products": low_stock_products,
            "latest_stock_movements": latest_stock_movements,
            "returned_products": returned_products,
            "defective_products": defective_products,
            "remaining_products": remaining_products,
            "top_selling_products": top_selling_products,
            
            # Charts / Graphs
            "monthly_history": monthly_history,
            "sales_history": history_results['sales_history'],  # Explicit sales history for reports
            "stock_movement_evolution": stock_movement_evolution,
            "stock_distribution_by_category": stock_distribution_by_category,
            "category_stats": stock_distribution_by_category,  # Alias for frontend reports
            
            # Legacy / Misc
            "recent_activities": recent_activities
        })

    def _get_history_data(self, request, default_start_date=None, default_end_date=None):
        """Helper to get history data for exports and display"""
        from sales.models import Order, OrderItem
        from ..models import Expense
        from django.db.models import Sum
        from django.db.models.functions import TruncDate
        from datetime import datetime, timedelta, date
        from django.utils import timezone
        
        today = timezone.now().date()
        
        # Parse Dates
        start_date_param = request.query_params.get('start_date')
        end_date_param = request.query_params.get('end_date')
        
        if start_date_param and end_date_param:
            try:
                history_start = datetime.strptime(start_date_param, '%Y-%m-%d').date()
                history_end = datetime.strptime(end_date_param, '%Y-%m-%d').date()
            except ValueError:
                history_start = default_start_date if default_start_date else (today - timedelta(days=30))
                history_end = default_end_date if default_end_date else today
        else:
            history_start = default_start_date if default_start_date else (today - timedelta(days=30))
            history_end = default_end_date if default_end_date else today

        # Sales & Orders Count
        daily_stats = (
            Order.objects
            .exclude(status__in=Order.NON_EFFECTIVE_STATUSES)
            .filter(date_created__date__range=[history_start, history_end])
            .annotate(day=TruncDate('date_created'))
            .values('day')
            .annotate(revenue=Sum('total_amount'), orders=Count('id'))
            .order_by('day')
        )
        stats_dict = {}
        order_counts_dict = {}
        for stat in daily_stats:
            if stat['day']:
                day_key = stat['day'].strftime('%Y-%m-%d') if isinstance(stat['day'], (date, datetime)) else str(stat['day'])
                stats_dict[day_key] = float(stat['revenue'] or 0)
                order_counts_dict[day_key] = stat['orders'] or 0

        # Coût d'achat des ventes par jour (pour un profit = CA - coût - dépenses)
        daily_cogs_stats = (
            OrderItem.objects
            .exclude(order__status__in=Order.NON_EFFECTIVE_STATUSES)
            .filter(order__date_created__date__range=[history_start, history_end])
            .annotate(day=TruncDate('order__date_created'))
            .values('day')
            .annotate(cogs=Sum(F('quantity') * F('purchase_price')))
        )
        cogs_dict = {}
        for stat in daily_cogs_stats:
            if stat['day']:
                day_key = stat['day'].strftime('%Y-%m-%d') if isinstance(stat['day'], (date, datetime)) else str(stat['day'])
                cogs_dict[day_key] = float(stat['cogs'] or 0)

        # Expenses
        daily_expenses_stats = (
            Expense.objects
            .filter(date__range=[history_start, history_end])
            .values('date')
            .annotate(expenses=Sum('amount'), day=F('date'))
            .order_by('date')
        )
        expenses_dict = {}
        for stat in daily_expenses_stats:
            if stat['day']:
                day_key = stat['day'].strftime('%Y-%m-%d') if isinstance(stat['day'], (date, datetime)) else str(stat['day'])
                expenses_dict[day_key] = float(stat['expenses'] or 0)

        monthly_list = []
        sales_history = [] # Detailed history for reports
        tabular_data = [] # For exports
        current_date_loop = history_start
        while current_date_loop <= history_end:
            date_str = current_date_loop.strftime('%Y-%m-%d')
            display_date = current_date_loop.strftime('%d %b')
            rev = float(stats_dict.get(date_str, 0))
            exp = float(expenses_dict.get(date_str, 0))
            cogs = float(cogs_dict.get(date_str, 0))
            profit = rev - cogs - exp
            order_count = int(order_counts_dict.get(date_str, 0))
            
            monthly_list.append({
                "name": display_date,
                "month": display_date,
                "revenue": rev,
                "expenses": exp,
                "cogs": cogs,
                "profit": profit,
                "orders": order_count
            })
            
            sales_history.append({
                "date": date_str,
                "revenue": rev,
                "orders": order_count
            })
            
            tabular_data.append([
                current_date_loop.strftime('%d/%m/%Y'),
                rev,
                exp,
                profit
            ])
            current_date_loop += timedelta(days=1)
            
        return {
            'monthly_list': monthly_list,
            'sales_history': sales_history,
            'tabular_data': tabular_data
        }

    @action(detail=False, methods=['get'])
    def export_pdf(self, request):
        """Exportation du rapport d'évolution en PDF"""
        from ..pdf_utils import export_to_pdf
        data = self._get_history_data(request)['tabular_data']
        headers = ['Date', 'Ventes (GNF)', 'Dépenses (GNF)', 'Profit (GNF)']
        return export_to_pdf(headers, data, "Rapport d'Évolution des Ventes", "Rapport_Ventes")

    @action(detail=False, methods=['get'])
    def export_excel(self, request):
        """Exportation du rapport d'évolution en Excel"""
        from ..excel_utils import export_to_excel
        data = self._get_history_data(request)['tabular_data']
        headers = ['Date', 'Ventes', 'Dépenses', 'Profit']
        return export_to_excel(headers, data, "Évolution des Ventes", "Rapport_Ventes")

