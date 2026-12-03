"""
Tests des calculs métier : ventes (commandes / factures), achats (bons de réception),
paiements, stock gros/détail, rapports financiers et tableau de bord.

Chaque test vérifie un montant ou une quantité attendue, calculée à la main.
"""
from datetime import date
from decimal import Decimal

from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from sales.models import Order, OrderItem

from .models import (
    Category, Client, Expense, ExpenseCategory, Inventory, Invoice, InvoiceItem,
    MonthlyProfitReport, Payment, PointOfSale, Product, Quote, QuoteItem, Receipt,
    ReceiptItem, StockMovement, Supplier,
)
from .services.finance_service import FinanceService
from .services.payment_service import PaymentService

D = Decimal


class CalcFixtureMixin:
    """Données communes : un produit vendu à l'unité ou par colis de 12."""

    def make_fixtures(self):
        self.user = User.objects.create_superuser('calc_admin', 'calc@example.test', 'pass1234')
        self.pos = PointOfSale.objects.create(name="Magasin Calcul", code="CALC")
        self.category = Category.objects.create(name="Boissons")
        self.supplier = Supplier.objects.create(name="Fournisseur Calcul")
        self.customer = Client.objects.create(name="Client Calcul")
        # Unité : achat 100, vente 150. Colis de 12 : achat 1100, vente 1600.
        self.product = Product.objects.create(
            name="Soda", sku="SODA-1", category=self.category, supplier=self.supplier,
            purchase_price=D('100'), selling_price=D('150'), units_per_box=12,
            wholesale_purchase_price=D('1100'), wholesale_selling_price=D('1600'),
        )
        self.product2 = Product.objects.create(
            name="Eau", sku="EAU-1", category=self.category,
            purchase_price=D('50'), selling_price=D('80'), units_per_box=6,
            wholesale_purchase_price=D('280'), wholesale_selling_price=D('450'),
        )
        # Seuil minimum à 0 pour pouvoir vendre tout le stock
        self.inv = Inventory.objects.create(product=self.product, point_of_sale=self.pos, quantity=240, reorder_level=0)
        self.inv2 = Inventory.objects.create(product=self.product2, point_of_sale=self.pos, quantity=60, reorder_level=0)

    def stock(self, product=None):
        product = product or self.product
        return Inventory.objects.get(product=product, point_of_sale=self.pos).quantity


# ---------------------------------------------------------------------------
# Produit
# ---------------------------------------------------------------------------
class ProductPriceTests(TestCase):
    def setUp(self):
        self.category = Category.objects.create(name="Cat")

    def test_margin_is_selling_minus_purchase(self):
        p = Product.objects.create(name="A", sku="A1", category=self.category,
                                   purchase_price=D('700'), selling_price=D('1000'))
        self.assertEqual(p.margin, D('300.00'))

    def test_margin_when_purchase_price_is_zero(self):
        p = Product.objects.create(name="B", sku="B1", category=self.category,
                                   purchase_price=D('0'), selling_price=D('500'), margin=D('999'))
        self.assertEqual(p.margin, D('500.00'))

    def test_wholesale_defaults_from_unit_prices(self):
        p = Product.objects.create(name="C", sku="C1", category=self.category,
                                   purchase_price=D('100'), selling_price=D('150'), units_per_box=10)
        self.assertEqual(p.wholesale_purchase_price, D('1000'))
        self.assertEqual(p.wholesale_selling_price, D('1500.00'))
        self.assertEqual(p.wholesale_margin, D('500.00'))


# ---------------------------------------------------------------------------
# Mouvements de stock
# ---------------------------------------------------------------------------
class StockMovementUnitTests(CalcFixtureMixin, TestCase):
    def setUp(self):
        self.make_fixtures()

    def test_wholesale_exit_checks_minimum_in_units(self):
        """2 colis = 24 unités : avec 30 en stock et un minimum de 10, la sortie doit être refusée."""
        self.inv.quantity = 30
        self.inv.reorder_level = 10
        self.inv.save()
        with self.assertRaises(ValidationError):
            StockMovement.objects.create(product=self.product, movement_type='exit', quantity=2,
                                         is_wholesale=True, from_point_of_sale=self.pos)
        self.assertEqual(self.stock(), 30)

    def test_manual_entry_is_counted_in_boxes(self):
        StockMovement.objects.create(product=self.product, movement_type='entry', quantity=2,
                                     from_point_of_sale=self.pos)
        self.assertEqual(self.stock(), 240 + 24)


# ---------------------------------------------------------------------------
# Commandes (ventes POS et "factures" du frontend)
# ---------------------------------------------------------------------------
class OrderCalculationAPITests(CalcFixtureMixin, APITestCase):
    def setUp(self):
        self.make_fixtures()
        self.client.force_authenticate(self.user)

    def post_order(self, **overrides):
        payload = {
            'client': self.customer.id,
            'point_of_sale': self.pos.id,
            'invoice_type': 'retail',
            'status': 'delivered',
            'items': [
                {'product': self.product.id, 'quantity': 3, 'unit_price': '150', 'is_wholesale': False},
            ],
        }
        payload.update(overrides)
        return self.client.post('/api/v1/orders/', payload, format='json')

    def test_mixed_cart_deducts_units_per_line(self):
        """Panier mixte : 3 unités au détail + 2 colis en gros dans une commande 'wholesale'."""
        resp = self.post_order(invoice_type='wholesale', items=[
            {'product': self.product.id, 'quantity': 3, 'unit_price': '150', 'is_wholesale': False},
            {'product': self.product.id, 'quantity': 2, 'unit_price': '1600', 'is_wholesale': True},
        ])
        self.assertEqual(resp.status_code, 201, resp.data)
        # 240 - 3 - 2*12 = 213 (avant : la ligne détail était multipliée par 12)
        self.assertEqual(self.stock(), 213)
        order = Order.objects.get(pk=resp.data['id'])
        self.assertEqual(order.total_amount, D('3650.00'))  # 3*150 + 2*1600
        # Coût : 3*100 + 2*1100 = 2500 -> bénéfice 1150
        self.assertEqual(order.get_total_cost(), D('2500'))
        self.assertEqual(order.get_profit(), D('1150.00'))

    def test_line_and_global_discounts(self):
        resp = self.post_order(discount='500', items=[
            {'product': self.product.id, 'quantity': 10, 'unit_price': '150', 'discount': '10'},
            {'product': self.product2.id, 'quantity': 5, 'unit_price': '80'},
        ])
        self.assertEqual(resp.status_code, 201, resp.data)
        order = Order.objects.get(pk=resp.data['id'])
        # 10*150*0.9 = 1350 ; 5*80 = 400 ; sous-total 1750 ; total 1250
        self.assertEqual(order.subtotal, D('1750.00'))
        self.assertEqual(order.total_amount, D('1250.00'))

    def test_global_discount_cannot_make_total_negative(self):
        resp = self.post_order(discount='99999')
        order = Order.objects.get(pk=resp.data['id'])
        self.assertEqual(order.total_amount, D('0.00'))

    def test_cash_given_above_total_is_capped(self):
        """Le client donne 1000 pour 450 : 550 de monnaie, encaissement = 450."""
        resp = self.post_order(amount_paid='1000', payment_method='cash')
        order = Order.objects.get(pk=resp.data['id'])
        self.assertEqual(order.total_amount, D('450.00'))
        self.assertEqual(order.amount_paid, D('450.00'))
        self.assertEqual(order.payment_status, 'paid')

    def test_partial_payment_status(self):
        resp = self.post_order(amount_paid='200', payment_method='cash')
        order = Order.objects.get(pk=resp.data['id'])
        self.assertEqual(order.payment_status, 'partial')

    def test_draft_does_not_touch_stock_then_validate_and_cancel(self):
        resp = self.post_order(status='draft', items=[
            {'product': self.product.id, 'quantity': 2, 'unit_price': '1600', 'is_wholesale': True},
        ])
        self.assertEqual(resp.status_code, 201, resp.data)
        order_id = resp.data['id']
        self.assertEqual(self.stock(), 240)  # brouillon : pas de sortie

        resp = self.client.patch(f'/api/v1/orders/{order_id}/', {'status': 'sent'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self.stock(), 216)

        resp = self.client.patch(f'/api/v1/orders/{order_id}/', {'status': 'cancelled'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self.stock(), 240)  # restauration exacte (colis -> unités)

    def test_cancel_restores_exactly_even_with_custom_price(self):
        """Avant : restauration basée sur la comparaison de prix -> incohérente si prix modifié."""
        resp = self.post_order(invoice_type='wholesale', items=[
            {'product': self.product.id, 'quantity': 1, 'unit_price': '1500', 'is_wholesale': True},
        ])
        self.assertEqual(self.stock(), 228)
        self.client.patch(f"/api/v1/orders/{resp.data['id']}/", {'status': 'cancelled'}, format='json')
        self.assertEqual(self.stock(), 240)

    def test_edit_order_items_adjusts_stock_and_totals(self):
        resp = self.post_order(status='sent')
        order_id = resp.data['id']
        self.assertEqual(self.stock(), 237)
        resp = self.client.patch(f'/api/v1/orders/{order_id}/', {
            'items': [{'product': self.product.id, 'quantity': 5, 'unit_price': '150'}],
            'discount': '50',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self.stock(), 235)
        order = Order.objects.get(pk=order_id)
        self.assertEqual(order.total_amount, D('700.00'))  # 5*150 - 50
        self.assertEqual(order.items.count(), 1)

    def test_insufficient_stock_rolls_back_everything(self):
        count_before = Order.objects.count()
        resp = self.post_order(items=[
            {'product': self.product.id, 'quantity': 30, 'unit_price': '1600', 'is_wholesale': True},
        ])  # 360 unités demandées pour 240
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(Order.objects.count(), count_before)
        self.assertEqual(self.stock(), 240)

    def test_add_payment_rejects_overpayment(self):
        resp = self.post_order()
        order_id = resp.data['id']
        resp = self.client.post(f'/api/v1/orders/{order_id}/add_payment/', {'amount': 500}, format='json')
        self.assertEqual(resp.status_code, 400)
        resp = self.client.post(f'/api/v1/orders/{order_id}/add_payment/', {'amount': 450}, format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['payment_status'], 'paid')

    def test_order_number_unique_after_deletion(self):
        first = Order.objects.get(pk=self.post_order().data['id'])
        second = Order.objects.get(pk=self.post_order().data['id'])
        first.restore_stock()
        first.delete()
        third = Order.objects.get(pk=self.post_order().data['id'])
        self.assertNotEqual(second.order_number, third.order_number)


# ---------------------------------------------------------------------------
# Factures (modèle Invoice)
# ---------------------------------------------------------------------------
class InvoiceCalculationTests(CalcFixtureMixin, TestCase):
    def setUp(self):
        self.make_fixtures()

    def make_invoice(self, status='draft', discount=D('0'), lines=None):
        inv = Invoice.objects.create(client=self.customer, point_of_sale=self.pos, status='draft',
                                     date_issued=date.today(), date_due=date.today(),
                                     discount_amount=discount, created_by=self.user)
        for product, qty, price, wholesale, disc in (lines or [(self.product, 4, D('150'), False, D('0'))]):
            InvoiceItem.objects.create(invoice=inv, product=product, quantity=qty, unit_price=price,
                                       is_wholesale=wholesale, discount=disc)
        inv.status = status
        inv.calculate_totals()
        return inv

    def test_totals_and_profit(self):
        inv = self.make_invoice(discount=D('100'), lines=[
            (self.product, 4, D('150'), False, D('10')),   # 540, coût 400, marge 140
            (self.product, 1, D('1600'), True, D('0')),    # 1600, coût 1100, marge 500
        ])
        self.assertEqual(inv.subtotal, D('2140.00'))
        self.assertEqual(inv.total_amount, D('2040.00'))
        self.assertEqual(inv.total_profit, D('540.00'))  # 140 + 500 - 100

    def test_discount_above_subtotal_is_capped_in_profit(self):
        inv = self.make_invoice(discount=D('5000'))  # sous-total 600, coût 400
        self.assertEqual(inv.total_amount, D('0.00'))
        self.assertEqual(inv.total_profit, D('-400.00'))  # et non 200 - 5000

    def test_overpayment_marks_invoice_paid(self):
        inv = self.make_invoice(status='sent')
        Payment.objects.create(invoice=inv, amount=D('700'), payment_date=date.today())
        inv.refresh_from_db()
        self.assertEqual(inv.status, 'paid')
        self.assertEqual(inv.get_remaining_amount(), D('0.00'))

    def test_cancel_restores_stock(self):
        inv = self.make_invoice(status='sent')
        self.assertEqual(self.stock(), 236)
        inv.status = 'cancelled'
        inv.save()
        self.assertEqual(self.stock(), 240)

    def test_stock_error_is_not_silently_ignored(self):
        inv = Invoice.objects.create(client=self.customer, point_of_sale=self.pos, status='draft',
                                     date_issued=date.today(), date_due=date.today())
        InvoiceItem.objects.create(invoice=inv, product=self.product, quantity=500, unit_price=D('150'))
        inv.status = 'sent'
        with self.assertRaises(ValidationError):
            inv.calculate_totals()

    def test_payment_service_keeps_valid_status(self):
        inv = self.make_invoice(status='sent')
        PaymentService().register_payment(inv, D('200'), 'mobile_money', self.user)
        inv.refresh_from_db()
        self.assertEqual(inv.status, 'sent')  # 'partially_paid' n'est pas un statut valide
        PaymentService().register_payment(inv, D('400'), 'cash', self.user)
        inv.refresh_from_db()
        self.assertEqual(inv.status, 'paid')

    def test_quote_conversion_keeps_totals_and_profit(self):
        self.user.profile.point_of_sale = self.pos
        self.user.profile.save()
        quote = Quote.objects.create(quote_number="QUO-T-1", client=self.customer, date_issued=date.today(),
                                     valid_until=date.today(), created_by=self.user)
        QuoteItem.objects.create(quote=quote, product=self.product, quantity=2, unit_price=D('150'), discount=D('0'))
        quote.calculate_totals()
        invoice = quote.convert_to_invoice()
        self.assertEqual(invoice.total_amount, D('300.00'))
        self.assertEqual(invoice.total_profit, D('100.00'))
        self.assertEqual(invoice.point_of_sale, self.pos)
        self.assertEqual(Invoice.objects.filter(invoice_number=invoice.invoice_number).count(), 1)


class InvoicePaymentAPITests(CalcFixtureMixin, APITestCase):
    def setUp(self):
        self.make_fixtures()
        self.client.force_authenticate(self.user)
        self.invoice = Invoice.objects.create(client=self.customer, point_of_sale=self.pos, status='draft',
                                              date_issued=date.today(), date_due=date.today())
        InvoiceItem.objects.create(invoice=self.invoice, product=self.product, quantity=4, unit_price=D('150'))
        self.invoice.status = 'sent'
        self.invoice.calculate_totals()  # total 600

    def test_amount_paid_is_exposed(self):
        Payment.objects.create(invoice=self.invoice, amount=D('250'), payment_date=date.today())
        resp = self.client.get(f'/api/v1/invoices/{self.invoice.id}/')
        self.assertEqual(D(resp.data['amount_paid']), D('250'))
        self.assertEqual(D(resp.data['balance']), D('350'))

    def test_payment_api_rejects_overpayment_and_zero(self):
        resp = self.client.post('/api/v1/payments/', {'invoice': self.invoice.id, 'amount': '601'}, format='json')
        self.assertEqual(resp.status_code, 400)
        resp = self.client.post('/api/v1/payments/', {'invoice': self.invoice.id, 'amount': '0'}, format='json')
        self.assertEqual(resp.status_code, 400)
        resp = self.client.post('/api/v1/payments/', {'invoice': self.invoice.id, 'amount': '600'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, 'paid')

    def test_deleting_payment_makes_invoice_due_again(self):
        payment = Payment.objects.create(invoice=self.invoice, amount=D('600'), payment_date=date.today())
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, 'paid')
        resp = self.client.delete(f'/api/v1/payments/{payment.id}/')
        self.assertEqual(resp.status_code, 204)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, 'sent')
        self.assertEqual(self.invoice.get_remaining_amount(), D('600.00'))

    def test_pos_invoice_payment_capped_to_total(self):
        resp = self.client.post('/api/v1/invoices/', {
            'client': self.customer.id, 'point_of_sale': self.pos.id, 'status': 'sent',
            'items': [{'product': self.product.id, 'quantity': 2, 'unit_price': '150'}],
            'payment_method': 'cash', 'amount_paid': '1000',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        invoice = Invoice.objects.get(pk=resp.data['id'])
        self.assertEqual(invoice.get_amount_paid(), D('300.00'))
        self.assertEqual(invoice.status, 'paid')
        self.assertEqual(self.stock(), 240 - 4 - 2)

    def test_cancel_invoice_via_api_restores_stock(self):
        self.assertEqual(self.stock(), 236)
        resp = self.client.patch(f'/api/v1/invoices/{self.invoice.id}/', {'status': 'cancelled'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self.stock(), 240)


# ---------------------------------------------------------------------------
# Achats : bons de réception
# ---------------------------------------------------------------------------
class ReceiptCalculationAPITests(CalcFixtureMixin, APITestCase):
    def setUp(self):
        self.make_fixtures()
        self.client.force_authenticate(self.user)

    def payload(self, **overrides):
        data = {
            'supplier': self.supplier.id,
            'point_of_sale': self.pos.id,
            'date_received': str(date.today()),
            'reference': 'BL-778',
            'status': 'received',
            'delivery_costs': '300',
            'items': [
                {'product': self.product.id, 'quantity': 2, 'unit_cost': '1100', 'is_wholesale': True},
                {'product': self.product2.id, 'quantity': 10, 'unit_cost': '80', 'is_wholesale': False},
            ],
        }
        data.update(overrides)
        return data

    def test_create_receipt_with_items_adds_stock_and_costs(self):
        resp = self.client.post('/api/v1/receipts/', self.payload(), format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        receipt = Receipt.objects.get(pk=resp.data['id'])
        self.assertTrue(receipt.receipt_number.startswith('REC-'))
        self.assertEqual(receipt.supplier_reference, 'BL-778')
        self.assertEqual(receipt.receiptitem_set.count(), 2)
        # Stock : +2 colis de 12 et +10 unités (la ligne détail n'est plus multipliée par 6)
        self.assertEqual(self.stock(self.product), 264)
        self.assertEqual(self.stock(self.product2), 70)
        # Marchandise 2*1100 + 10*80 = 3000 ; frais 300 répartis au prorata (10%)
        line1 = receipt.receiptitem_set.get(product=self.product)
        line2 = receipt.receiptitem_set.get(product=self.product2)
        self.assertEqual(line1.unit_cost, D('1210.00'))
        self.assertEqual(line2.unit_cost, D('88.00'))
        self.assertEqual(receipt.total_amount, D('3300.00'))

    def test_draft_receipt_total_includes_delivery_and_no_stock(self):
        resp = self.client.post('/api/v1/receipts/', self.payload(status='pending'), format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['status'], 'pending')
        receipt = Receipt.objects.get(pk=resp.data['id'])
        self.assertEqual(receipt.total_amount, D('3300.00'))
        self.assertEqual(self.stock(self.product), 240)

    def test_revert_and_revalidate_does_not_double_delivery_costs(self):
        resp = self.client.post('/api/v1/receipts/', self.payload(), format='json')
        rid = resp.data['id']
        self.client.patch(f'/api/v1/receipts/{rid}/', {'status': 'pending'}, format='json')
        self.assertEqual(self.stock(self.product), 240)
        self.assertEqual(self.stock(self.product2), 60)
        self.client.patch(f'/api/v1/receipts/{rid}/', {'status': 'received'}, format='json')
        receipt = Receipt.objects.get(pk=rid)
        self.assertEqual(receipt.receiptitem_set.get(product=self.product).unit_cost, D('1210.00'))
        self.assertEqual(receipt.total_amount, D('3300.00'))
        self.assertEqual(self.stock(self.product), 264)

    def test_edit_receipt_items(self):
        resp = self.client.post('/api/v1/receipts/', self.payload(delivery_costs='0'), format='json')
        rid = resp.data['id']
        resp = self.client.put(f'/api/v1/receipts/{rid}/', self.payload(delivery_costs='0', items=[
            {'product': self.product.id, 'quantity': 1, 'unit_cost': '1100', 'is_wholesale': True},
        ]), format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self.stock(self.product), 252)
        self.assertEqual(self.stock(self.product2), 60)
        self.assertEqual(Receipt.objects.get(pk=rid).total_amount, D('1100.00'))

    def test_receipt_numbers_are_unique(self):
        r1 = self.client.post('/api/v1/receipts/', self.payload(), format='json')
        r2 = self.client.post('/api/v1/receipts/', self.payload(), format='json')
        self.assertEqual(r2.status_code, 201, r2.data)
        self.assertNotEqual(r1.data['receipt_number'], r2.data['receipt_number'])

    def test_cannot_receive_without_items(self):
        resp = self.client.post('/api/v1/receipts/', self.payload(items=[]), format='json')
        self.assertEqual(resp.status_code, 400)


# ---------------------------------------------------------------------------
# Rapports financiers et tableau de bord
# ---------------------------------------------------------------------------
class FinanceAndDashboardTests(CalcFixtureMixin, APITestCase):
    def setUp(self):
        self.make_fixtures()
        self.client.force_authenticate(self.user)
        # Vente : 3 unités (450) + 1 colis (1600) - remise 50 = 2000 ; coût 300 + 1100 = 1400
        resp = self.client.post('/api/v1/orders/', {
            'client': self.customer.id, 'point_of_sale': self.pos.id, 'status': 'delivered',
            'discount': '50',
            'items': [
                {'product': self.product.id, 'quantity': 3, 'unit_price': '150', 'is_wholesale': False},
                {'product': self.product.id, 'quantity': 1, 'unit_price': '1600', 'is_wholesale': True},
            ],
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        # Vente annulée : ne doit compter nulle part
        resp = self.client.post('/api/v1/orders/', {
            'client': self.customer.id, 'point_of_sale': self.pos.id, 'status': 'delivered',
            'items': [{'product': self.product2.id, 'quantity': 5, 'unit_price': '80'}],
        }, format='json')
        self.client.patch(f"/api/v1/orders/{resp.data['id']}/", {'status': 'cancelled'}, format='json')
        cat = ExpenseCategory.objects.create(name="Loyer")
        Expense.objects.create(reference="EXP-1", category=cat, point_of_sale=self.pos,
                               amount=D('200'), date=timezone.now().date(), description="Loyer")

    def test_monthly_profit_report(self):
        today = timezone.now()
        report = FinanceService.generate_monthly_report(today.month, today.year, self.pos)
        self.assertEqual(report.total_sales_brut, D('2050.00'))
        self.assertEqual(report.total_discounts, D('50.00'))
        self.assertEqual(report.total_cost_of_goods, D('1400.00'))
        self.assertEqual(report.gross_profit, D('600.00'))
        self.assertEqual(report.total_expenses, D('200.00'))
        self.assertEqual(report.net_interest, D('400.00'))
        # Cohérence : brut - remises - coût = bénéfice brut
        self.assertEqual(report.total_sales_brut - report.total_discounts - report.total_cost_of_goods,
                         report.gross_profit)

    def test_report_is_updated_automatically_by_orders(self):
        today = timezone.now()
        report = MonthlyProfitReport.objects.get(month=today.month, year=today.year, point_of_sale=self.pos)
        self.assertEqual(report.gross_profit, D('600.00'))

    def test_discount_analytics(self):
        today = timezone.now()
        data = FinanceService.get_discount_analytics(today.month, today.year, self.pos)
        self.assertEqual(data['gross_revenue'], 2050.0)
        self.assertEqual(data['net_revenue'], 2000.0)
        self.assertEqual(data['total_discounts'], 50.0)
        self.assertEqual(data['order_count'], 1)

    def test_dashboard_kpis(self):
        resp = self.client.get('/api/v1/dashboard/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['today_sales'], 2000.0)        # annulée exclue
        self.assertEqual(resp.data['today_orders'], 1)
        self.assertEqual(resp.data['total_sales_value'], 2000.0)
        self.assertEqual(resp.data['monthly_revenue'], 2000.0)
        self.assertEqual(resp.data['monthly_cogs'], 1400.0)
        self.assertEqual(resp.data['gross_profit'], 600.0)
        self.assertEqual(resp.data['net_profit'], 400.0)           # 2000 - 1400 - 200
        today_key = timezone.now().date().strftime('%d %b')
        day = next(d for d in resp.data['monthly_history'] if d['name'] == today_key)
        self.assertEqual(day['revenue'], 2000.0)
        self.assertEqual(day['profit'], 400.0)
        # Sorties du jour en unités : 3 + 12 (vente) + 5 (annulée) = 20, retour de 5 en entrée
        evo = resp.data['stock_movement_evolution'][-1]
        self.assertEqual(evo['exits'], 20)
        self.assertEqual(evo['entries'], 5)


# ---------------------------------------------------------------------------
# Conditionnements du dépôt de boissons
# ---------------------------------------------------------------------------
class PackagingRulesTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_superuser('pack_admin', 'pack@example.test', 'pass1234')
        self.client.force_authenticate(self.user)
        self.category = Category.objects.create(name="Bières")
        self.pos = PointOfSale.objects.create(name="Dépôt", code="DEP")

    def create(self, **data):
        payload = {'name': 'Produit', 'category': self.category.id,
                   'purchase_price': '1000', 'selling_price': '1500'}
        payload.update(data)
        return self.client.post('/api/v1/products/', payload, format='json')

    def test_standard_packaging_sets_units(self):
        for packaging, units in [('carton', 12), ('crate', 24), ('pack', 12), ('unit', 1)]:
            resp = self.create(name=f"P-{packaging}", packaging_type=packaging, units_per_box=7)
            self.assertEqual(resp.status_code, 201, resp.data)
            self.assertEqual(resp.data['units_per_box'], units, packaging)

    def test_other_packaging_keeps_free_value(self):
        resp = self.create(packaging_type='other', units_per_box=6)
        self.assertEqual(resp.data['units_per_box'], 6)

    def test_crate_defaults_wholesale_prices_to_24_bottles(self):
        resp = self.create(name="Guilux", packaging_type='crate')
        self.assertEqual(D(resp.data['wholesale_purchase_price']), D('24000'))
        self.assertEqual(D(resp.data['wholesale_selling_price']), D('36000'))

    def test_box_price_below_unit_price_is_rejected(self):
        resp = self.create(packaging_type='carton', wholesale_purchase_price='800',
                           wholesale_selling_price='1200')
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(Product.objects.count(), 0)

    def test_editing_inconsistent_existing_product_is_rejected(self):
        """Cas réel trouvé en base : prix « gros » saisis par bouteille."""
        p = Product.objects.create(name="pastis", sku="PAS-1", category=self.category, units_per_box=12,
                                   purchase_price=D('12000'), selling_price=D('17000'),
                                   wholesale_purchase_price=D('10000'), wholesale_selling_price=D('15000'))
        resp = self.client.patch(f'/api/v1/products/{p.id}/', {'name': 'Pastis'}, format='json')
        self.assertEqual(resp.status_code, 400)
        resp = self.client.patch(f'/api/v1/products/{p.id}/', {
            'wholesale_purchase_price': '144000', 'wholesale_selling_price': '195000'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_crate_sale_deducts_24_bottles(self):
        resp = self.create(name="Guilux", packaging_type='crate')
        product = Product.objects.get(pk=resp.data['id'])
        Inventory.objects.create(product=product, point_of_sale=self.pos, quantity=100, reorder_level=0)
        customer = Client.objects.create(name="Bar")
        resp = self.client.post('/api/v1/orders/', {
            'client': customer.id, 'point_of_sale': self.pos.id, 'status': 'delivered',
            'items': [{'product': product.id, 'quantity': 3, 'unit_price': '36000', 'is_wholesale': True}],
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(Inventory.objects.get(product=product).quantity, 100 - 72)
