import { render, screen } from '@testing-library/react';
import { PaymentDialog } from '../PaymentDialog';
import { describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Order } from '@/types';


// Mock dependencies
vi.mock('@/services/salesService', () => ({
    default: {
        addPayment: vi.fn().mockResolvedValue({}),
    },
}));

const invoiceMock: Order = {
    id: 1,
    order_number: 'INV-001',
    client: 1,
    client_name: 'John Doe',
    order_type: 'retail',
    status: 'pending',
    payment_status: 'unpaid',
    date_created: '2023-01-01',
    date_updated: '2023-01-01',
    subtotal: 100000,
    discount: 0,
    total_amount: 100000,
    amount_paid: 0,
    stock_deducted: false,
    notes: '',
    created_by: 1,
    point_of_sale: null,
    items: [],
};

const createTestQueryClient = () => new QueryClient({
    defaultOptions: {
        queries: {
            retry: false,
        },
    },
});

describe('PaymentDialog Component', () => {
    it('renders correctly when open', () => {
        render(
            <QueryClientProvider client={createTestQueryClient()}>
                <PaymentDialog 
                    open={true} 
                    onOpenChange={vi.fn()} 
                    invoice={invoiceMock} 
                    onSuccess={vi.fn()} 
                />
            </QueryClientProvider>
        );

        expect(screen.getByText('Enregistrer un paiement')).toBeInTheDocument();
        expect(screen.getByText(/INV-001/)).toBeInTheDocument();
        expect(screen.getByLabelText('Montant')).toBeInTheDocument();
    });

    it('does not render when invoice is null', () => {
        render(
            <QueryClientProvider client={createTestQueryClient()}>
                <PaymentDialog 
                    open={true} 
                    onOpenChange={vi.fn()} 
                    invoice={null} 
                    onSuccess={vi.fn()} 
                />
            </QueryClientProvider>
        );

        expect(screen.queryByText('Enregistrer un paiement')).not.toBeInTheDocument();
    });
});
