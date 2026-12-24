import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StockStatusTab } from './StockStatusTab';
import type { PaginatedResponse, Product } from '@/types';

const products = {
  count: 3,
  next: null,
  previous: null,
  results: [
    { id: 1, name: 'Produit A', sku: 'A1', current_stock: 5, reorder_level: 10, stock_analysis: { analysis: 'ok' } },
    { id: 2, name: 'Produit B', sku: 'B2', current_stock: 0, reorder_level: 3 },
    { id: 3, name: 'Produit C', sku: 'C3', current_stock: 50, reorder_level: 3 },
  ],
} as unknown as PaginatedResponse<Product>;

describe('StockStatusTab', () => {
  it('affiche le stock global et les compteurs d\'alerte et de rupture', () => {
    render(
      <StockStatusTab products={products} isLoadingProducts={false} stockPage={1} setStockPage={vi.fn()} />
    );

    // Stock global = 5 + 0 + 50
    expect(screen.getByText('55')).toBeDefined();
    // Une alerte (stock faible > 0 et <= seuil), une rupture
    const counters = screen.getAllByText('1');
    expect(counters.length).toBeGreaterThanOrEqual(2);
  });

  it('affiche un statut par produit : en stock, faible, rupture', () => {
    render(
      <StockStatusTab products={products} isLoadingProducts={false} stockPage={1} setStockPage={vi.fn()} />
    );

    expect(screen.getByText('Produit A')).toBeDefined();
    expect(screen.getByText('Faible')).toBeDefined();
    expect(screen.getByText('Rupture')).toBeDefined();
    expect(screen.getByText('En stock')).toBeDefined();
  });

  it('n\'affiche pas la pagination quand il y a 10 produits ou moins', () => {
    render(
      <StockStatusTab products={products} isLoadingProducts={false} stockPage={1} setStockPage={vi.fn()} />
    );

    expect(screen.queryByText(/Affichage de/)).toBeNull();
  });

  it('affiche des lignes de chargement pendant la requête', () => {
    const { container } = render(
      <StockStatusTab products={undefined} isLoadingProducts={true} stockPage={1} setStockPage={vi.fn()} />
    );

    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
  });
});
