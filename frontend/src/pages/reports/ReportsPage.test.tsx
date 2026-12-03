import { screen, waitFor, fireEvent } from '@testing-library/react';
import { render } from '@/tests/test-utils';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ReportsPage } from './ReportsPage';
import dashboardService from '@/services/dashboardService';
import { downloadBlob } from '@/lib/utils';

// Mock the service
vi.mock('@/services/dashboardService', () => ({
  default: {
    getStats: vi.fn(),
    exportExcel: vi.fn(),
    exportPdf: vi.fn(),
  },
}));

// Mock utils
vi.mock('@/lib/utils', async () => {
    const actual = await vi.importActual('@/lib/utils');
    return {
        ...actual,
        formatCurrency: (amount: number) => `MOCK_${amount}_GNF`,
        downloadBlob: vi.fn(),
    };
});

// Mock Recharts ResponsiveContainer
vi.mock('recharts', async () => {
    const original = await vi.importActual('recharts');
    return {
      ...original,
      // We render a simple div with data-testid to verify presence
      ResponsiveContainer: ({ children }: { children: any }) => (
        <div style={{ width: 800, height: 400 }} data-testid="recharts-container">{children}</div>
      ),
    };
});

const mockStats = {
  total_revenue: 4200000,
  monthly_revenue: 2500000,
  sales_history: [
    { date: '2024-01-15', revenue: 150000, orders: 3 },
    { date: '2024-01-16', revenue: 160000, orders: 4 },
  ],
  category_stats: [
    { category_name: 'Electronics', total_revenue: 5000000 },
    { category_name: 'Clothing', total_revenue: 3000000 },
  ],
};

const emptyStats = {
  total_revenue: 0,
  monthly_revenue: 0,
  sales_history: [],
  category_stats: [],
};

describe('ReportsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render page title and description', () => {
    vi.mocked(dashboardService.getStats).mockResolvedValue(mockStats as never);
    render(<ReportsPage />);

    expect(screen.getByText('Rapports & Analyses')).toBeInTheDocument();
    expect(screen.getByText(/Visualisez les performances de votre entreprise/)).toBeInTheDocument();
  });

  it('should download the exported files', async () => {
    vi.mocked(dashboardService.getStats).mockResolvedValue(mockStats as never);
    const pdf = new Blob(['%PDF'], { type: 'application/pdf' });
    const xlsx = new Blob(['PK']);
    vi.mocked(dashboardService.exportPdf).mockResolvedValue(pdf as never);
    vi.mocked(dashboardService.exportExcel).mockResolvedValue(xlsx as never);
    render(<ReportsPage />);

    fireEvent.click(screen.getByRole('button', { name: /Excel/ }));
    fireEvent.click(screen.getByRole('button', { name: /PDF/ }));

    expect(dashboardService.exportExcel).toHaveBeenCalledTimes(1);
    expect(dashboardService.exportPdf).toHaveBeenCalledTimes(1);
    // Le fichier doit réellement être téléchargé, pas seulement récupéré
    await waitFor(() => {
      expect(downloadBlob).toHaveBeenCalledWith(pdf, expect.stringMatching(/\.pdf$/), 'application/pdf');
      expect(downloadBlob).toHaveBeenCalledWith(xlsx, expect.stringMatching(/\.xlsx$/));
    });
  });

  it('should render summary cards with data', async () => {
    vi.mocked(dashboardService.getStats).mockResolvedValue(mockStats as never);
    render(<ReportsPage />);

    expect(await screen.findByText(`MOCK_${mockStats.total_revenue}_GNF`)).toBeInTheDocument();
    expect(screen.getByText(`MOCK_${mockStats.monthly_revenue}_GNF`)).toBeInTheDocument();
    expect(screen.getByText("Chiffre d'Affaires")).toBeInTheDocument();
    expect(screen.getByText('Volume Mensuel')).toBeInTheDocument();
  });

  it('should render all charts when data is available', async () => {
    vi.mocked(dashboardService.getStats).mockResolvedValue(mockStats as never);
    render(<ReportsPage />);

    await waitFor(() => {
      expect(screen.getAllByTestId('recharts-container')).toHaveLength(4);
    });
    expect(screen.queryByText('Aucune donnée disponible')).not.toBeInTheDocument();
  });

  it('should display "Aucune donnée disponible" when data is empty', async () => {
    vi.mocked(dashboardService.getStats).mockResolvedValue(emptyStats as never);
    render(<ReportsPage />);

    await waitFor(() => {
      expect(screen.getAllByText('Aucune donnée disponible')).toHaveLength(2);
    });
  });

  it('should handle loading state gracefully', () => {
    vi.mocked(dashboardService.getStats).mockReturnValue(new Promise(() => {}));
    render(<ReportsPage />);

    expect(screen.getAllByText('...')).toHaveLength(2);
  });
});
