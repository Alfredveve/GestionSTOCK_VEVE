import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProductForm } from './ProductForm';
import inventoryService from '@/services/inventoryService';
import type { Product } from '@/types';

vi.mock('@/services/inventoryService', () => ({
    default: {
        getCategories: vi.fn(() => Promise.resolve({ results: [{ id: 1, name: 'Bières' }] })),
        createProduct: vi.fn(() => Promise.resolve({ id: 1 })),
        updateProduct: vi.fn(() => Promise.resolve({ id: 1 })),
    }
}));

vi.mock('@/services/purchasesService', () => ({
    default: { getSuppliers: vi.fn(() => Promise.resolve({ results: [] })) }
}));

const pastis = {
    id: 7, name: 'pastis', sku: 'PAS-1', description: '', category: 1, category_name: 'Liqueur',
    supplier: null, supplier_name: null, purchase_price: '12000', selling_price: '17000', margin: '5000',
    packaging_type: 'other', units_per_box: 12, wholesale_purchase_price: '10000',
    wholesale_selling_price: '15000', wholesale_margin: '5000', current_stock: 0, stock_status: 'out_of_stock',
    stock_analysis: { colis: 0, unites: 0, analysis: '' }, reorder_level: 5, image: null,
    created_at: '', updated_at: '',
} as Product;

function renderForm(product?: Product) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <ProductForm isOpen onClose={() => {}} product={product} />
        </QueryClientProvider>
    );
}

describe('ProductForm - conditionnement', () => {
    beforeEach(() => vi.clearAllMocks());

    it('le type de conditionnement fixe les unités par colis', () => {
        renderForm();
        const packaging = screen.getByLabelText('Conditionnement') as HTMLSelectElement;
        const units = screen.getByLabelText(/Unités par colis/) as HTMLInputElement;

        fireEvent.change(packaging, { target: { value: 'crate' } });
        expect(units.value).toBe('24');
        expect(units.disabled).toBe(true);

        fireEvent.change(packaging, { target: { value: 'carton' } });
        expect(units.value).toBe('12');

        fireEvent.change(packaging, { target: { value: 'other' } });
        expect(units.disabled).toBe(false);
    });

    it('signale et bloque des prix de gros inférieurs au prix unitaire', async () => {
        renderForm(pastis);
        await screen.findByRole('option', { name: 'Bières' });
        expect(screen.getAllByText(/ne peut pas être inférieur au prix d'une unité/)).toHaveLength(2);
        expect(screen.getByText(/Référence : 144\s?000 GNF/u)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le produit/ }));
        expect(inventoryService.updateProduct).not.toHaveBeenCalled();

        fireEvent.change(screen.getByLabelText('Achat (Gros)'), { target: { value: '144000' } });
        fireEvent.change(screen.getByLabelText('Vente (Gros)'), { target: { value: '195000' } });
        expect(screen.queryByText(/ne peut pas être inférieur/)).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le produit/ }));
        await waitFor(() => expect(inventoryService.updateProduct).toHaveBeenCalledWith(7, expect.objectContaining({
            packaging_type: 'other', units_per_box: 12, wholesale_purchase_price: 144000,
        })));
    });
});
