# Modèles de l'application inventory, regroupés par domaine.
# Ils restent importables depuis inventory.models.
from .catalog import Category, Supplier, Client, Product, PointOfSale  # noqa: F401
from .stock import Inventory, StockMovement  # noqa: F401
from .app_settings import Settings  # noqa: F401
from .sales import Invoice, InvoiceItem, Receipt, ReceiptItem, Payment  # noqa: F401
from .accounts import PasswordResetCode, UserProfile  # noqa: F401
from .quotes import Quote, QuoteItem  # noqa: F401
from .expenses import ExpenseCategory, Expense, MonthlyProfitReport  # noqa: F401
from .notifications import Notification  # noqa: F401
