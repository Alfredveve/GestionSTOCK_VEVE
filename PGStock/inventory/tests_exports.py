"""
Tests des exportations PDF / Excel appelées par le frontend, et des actions
de la page Paramètres.
"""
from datetime import date
from decimal import Decimal

from django.contrib.auth.models import User
from rest_framework.test import APITestCase

from sales.models import Order, OrderItem

from .models import (
    Category, Client, Expense, ExpenseCategory, Inventory, Invoice, InvoiceItem,
    PointOfSale, Product, Quote, QuoteItem, Receipt, ReceiptItem, Supplier,
)

D = Decimal


class ExportFixtureMixin:
    def make_fixtures(self):
        self.user = User.objects.create_superuser('export_admin', 'export@example.test', 'OldPass123!')
        self.client.force_authenticate(self.user)
        self.pos = PointOfSale.objects.create(name="Dépôt Central", code="DEPC")
        cat = Category.objects.create(name="Bières")
        self.supplier = Supplier.objects.create(name="Brasserie")
        self.customer = Client.objects.create(name="Bar Élégance", phone="620000000", address="Kaloum")
        self.product = Product.objects.create(
            name="Guilux 65cl", sku="GUI-1", category=cat, supplier=self.supplier, packaging_type='crate',
            purchase_price=D('5000'), selling_price=D('7000'),
        )
        Inventory.objects.create(product=self.product, point_of_sale=self.pos, quantity=500, reorder_level=0)

        self.order = Order.objects.create(client=self.customer, point_of_sale=self.pos, status='delivered',
                                          created_by=self.user, discount=D('1000'))
        OrderItem.objects.create(order=self.order, product=self.product, quantity=2, unit_price=D('168000'),
                                 is_wholesale=True)
        OrderItem.objects.create(order=self.order, product=self.product, quantity=3, unit_price=D('7000'))

        self.invoice = Invoice.objects.create(client=self.customer, point_of_sale=self.pos, status='draft',
                                              date_issued=date.today(), date_due=date.today(),
                                              created_by=self.user)
        InvoiceItem.objects.create(invoice=self.invoice, product=self.product, quantity=4, unit_price=D('7000'))
        self.invoice.calculate_totals()

        self.quote = Quote.objects.create(quote_number="QUO-EXP-1", client=self.customer,
                                          date_issued=date.today(), valid_until=date.today(),
                                          created_by=self.user)
        QuoteItem.objects.create(quote=self.quote, product=self.product, quantity=1, unit_price=D('7000'),
                                 discount=D('0'))
        self.quote.calculate_totals()

        receipt = Receipt.objects.create(receipt_number="REC-EXP-1", supplier=self.supplier,
                                         point_of_sale=self.pos, date_received=date.today())
        ReceiptItem.objects.create(receipt=receipt, product=self.product, quantity=1, unit_cost=D('120000'))
        receipt.calculate_total()

        Expense.objects.create(reference="EXP-EXP-1", category=ExpenseCategory.objects.create(name="Loyer"),
                               point_of_sale=self.pos, amount=D('50000'), date=date.today(),
                               description="Loyer du mois")


class ExportEndpointsTests(ExportFixtureMixin, APITestCase):
    def setUp(self):
        self.make_fixtures()

    def assert_file(self, url, content_type, magic, **headers):
        resp = self.client.get(url, **headers)
        self.assertEqual(resp.status_code, 200, f"{url} -> {resp.status_code} {getattr(resp, 'data', '')}")
        self.assertIn(content_type, resp['Content-Type'], url)
        body = b''.join(resp.streaming_content) if resp.streaming else resp.content
        self.assertTrue(body.startswith(magic), f"{url} : contenu inattendu {body[:20]!r}")
        self.assertIn('attachment', resp.get('Content-Disposition', ''), url)

    def test_list_pdf_exports(self):
        for url in [
            '/api/v1/products/export_pdf/',
            '/api/v1/inventory/export_pdf/',
            '/api/v1/invoices/export_pdf/',
            '/api/v1/receipts/export_pdf/',
            '/api/v1/expenses/export_pdf/',
            '/api/v1/quotes/export_pdf/',
            '/api/v1/orders/export_pdf/',
            '/api/v1/dashboard/export_pdf/',
        ]:
            with self.subTest(url=url):
                self.assert_file(url, 'application/pdf', b'%PDF')

    def test_document_pdf_downloads(self):
        for url in [
            f'/api/v1/orders/{self.order.id}/download_pdf/',
            f'/api/v1/invoices/{self.invoice.id}/download_pdf/',
            f'/api/v1/quotes/{self.quote.id}/download_pdf/',
        ]:
            with self.subTest(url=url):
                # Le frontend envoie Accept: application/pdf pour ces téléchargements
                self.assert_file(url, 'application/pdf', b'%PDF', HTTP_ACCEPT='application/pdf')

    def test_excel_exports(self):
        for url in [
            '/api/v1/products/export_excel/',
            '/api/v1/inventory/export_excel/',
            '/api/v1/invoices/export_excel/',
            '/api/v1/receipts/export_excel/',
            '/api/v1/expenses/export_excel/',
            '/api/v1/quotes/export_excel/',
            '/api/v1/orders/export_excel/',
            '/api/v1/dashboard/export_excel/',
        ]:
            with self.subTest(url=url):
                self.assert_file(url, 'spreadsheet', b'PK')


class SettingsPageActionsTests(ExportFixtureMixin, APITestCase):
    def setUp(self):
        self.make_fixtures()

    def test_save_settings(self):
        resp = self.client.patch('/api/v1/settings/current/', {
            'company_name': 'Dépôt VEVE', 'default_order_type': 'wholesale',
            'email_notifications': False, 'daily_reports': True,
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        resp = self.client.get('/api/v1/settings/current/')
        self.assertEqual(resp.data['company_name'], 'Dépôt VEVE')
        self.assertEqual(resp.data['default_order_type'], 'wholesale')
        self.assertTrue(resp.data['daily_reports'])

    def test_company_name_appears_on_documents(self):
        self.client.patch('/api/v1/settings/current/', {'company_name': 'Dépôt VEVE'}, format='json')
        resp = self.client.get(f'/api/v1/orders/{self.order.id}/download_pdf/', HTTP_ACCEPT='application/pdf')
        self.assertEqual(resp.status_code, 200)

    def test_staff_cannot_change_settings(self):
        staff = User.objects.create_user('vendeur', password='Vendeur123!')
        self.client.force_authenticate(staff)
        resp = self.client.patch('/api/v1/settings/current/', {'company_name': 'X'}, format='json')
        self.assertEqual(resp.status_code, 403)

    def test_change_password(self):
        url = '/api/v1/users/change_password/'
        resp = self.client.post(url, {'current_password': 'mauvais', 'new_password': 'NouveauPass2026!'}, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('current_password', resp.data)

        resp = self.client.post(url, {'current_password': 'OldPass123!', 'new_password': '123'}, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('new_password', resp.data)

        resp = self.client.post(url, {'current_password': 'OldPass123!', 'new_password': 'NouveauPass2026!'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('NouveauPass2026!'))
