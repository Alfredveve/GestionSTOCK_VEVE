import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { InvoiceForm } from './InvoiceForm';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import inventoryService from '@/services/inventoryService';
import salesService from '@/services/salesService';

// Mock services
vi.mock('@/services/inventoryService', () => ({
  default: {
    getProducts: vi.fn(),
  }
}));

vi.mock('@/services/salesService', () => ({
  default: {
    createOrder: vi.fn(),
    updateOrder: vi.fn(),
    getOrder: vi.fn(),
    getClients: vi.fn(),
    getPointsOfSale: vi.fn(() => Promise.resolve({ results: [] })),
  }
}));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <BrowserRouter>
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  </BrowserRouter>
);

describe('InvoiceForm Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
    
    (inventoryService.getProducts as any).mockResolvedValue({
      results: [
        { id: 1, name: 'Product A', selling_price: '500', current_stock: 50, sku: 'PA' }
      ]
    });
    (salesService.getClients as any).mockResolvedValue({
      results: [
        { id: 1, name: 'Client A' }
      ]
    });
  });

  it('should render form fields correctly', async () => {
    render(<InvoiceForm />, { wrapper });

    expect(await screen.findByText('Product A')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Rechercher un produit...')).toBeInTheDocument();
    expect(screen.getByText(/Sélectionner un client/i)).toBeInTheDocument();
    expect(screen.getByText('Le panier est vide')).toBeInTheDocument();
    expect(screen.getByText('Total à Payer')).toBeInTheDocument();
  });

  it('should calculate totals when adding an item', async () => {
    render(<InvoiceForm />, { wrapper });

    fireEvent.click(await screen.findByText('Product A'));

    await waitFor(() => {
      expect(screen.queryByText('Le panier est vide')).not.toBeInTheDocument();
    });
    const totalRow = screen.getByText('Total à Payer').parentElement as HTMLElement;
    expect(within(totalRow).getByText(/500/)).toBeInTheDocument();
  });
});
