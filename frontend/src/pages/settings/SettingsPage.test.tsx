import { screen, fireEvent, waitFor, render as rtlRender } from '@testing-library/react';
import { render } from '@/tests/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SettingsPage } from './SettingsPage';
import settingsService from '@/services/settingsService';

vi.mock('@/services/settingsService', () => ({
  default: {
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    changePassword: vi.fn(),
    resetApplication: vi.fn(),
    getUsers: vi.fn(),
    setUserActive: vi.fn(),
  },
}));

vi.mock('@/store/authStore', () => ({
  useAuthStore: (sel?: (s: unknown) => unknown) => {
    const state = { user: { id: 1, username: 'veve', is_superuser: true, role: 'ADMIN' } };
    return sel ? sel(state) : state;
  },
}));

const users = [
  { id: 1, username: 'veve', email: 'v@example.test', is_superuser: true, is_staff: true, is_active: true,
    first_name: '', last_name: '', date_joined: '2026-01-01T00:00:00Z', last_login: '2026-12-03T07:00:00Z' },
  { id: 2, username: 'nouveau', email: 'n@example.test', is_superuser: false, is_staff: false, is_active: false,
    first_name: '', last_name: '', date_joined: '2026-12-03T08:00:00Z', last_login: null },
];

function renderAt(entry: string | { pathname: string; state: unknown }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return rtlRender(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}><SettingsPage /></MemoryRouter>
    </QueryClientProvider>
  );
}

const serverSettings = {
  id: 1, company_name: 'Dépôt VEVE', language: 'fr', currency: 'GNF', default_order_type: 'retail',
  email_notifications: true, daily_reports: false, new_customer_notifications: false, smart_rounding: false,
};

describe('SettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(settingsService.getSettings).mockResolvedValue(serverSettings as never);
    vi.mocked(settingsService.updateSettings).mockImplementation(async (d) => ({ ...serverSettings, ...d }) as never);
  });

  it('enregistre uniquement les champs connus du serveur', async () => {
    render(<SettingsPage />);
    const name = await screen.findByDisplayValue('Dépôt VEVE');
    fireEvent.change(name, { target: { value: 'Dépôt VEVE Kaloum' } });

    fireEvent.click(screen.getByRole('button', { name: /Ventes/ }));
    fireEvent.change(await screen.findByLabelText('Type de vente par défaut'), { target: { value: 'wholesale' } });

    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }));
    await waitFor(() => expect(settingsService.updateSettings).toHaveBeenCalledTimes(1));
    const payload = vi.mocked(settingsService.updateSettings).mock.calls[0][0];
    expect(payload).toMatchObject({ company_name: 'Dépôt VEVE Kaloum', default_order_type: 'wholesale' });
    expect(payload).not.toHaveProperty('tax_rate');
    expect(payload).not.toHaveProperty('id');
  });

  it('change le mot de passe via l’API', async () => {
    vi.mocked(settingsService.changePassword).mockResolvedValue({ message: 'ok' });
    render(<SettingsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Sécurité/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Changer' }, { timeout: 5000 }));

    const inputs = document.querySelectorAll('input[type="password"]');
    expect(inputs).toHaveLength(3);
    fireEvent.change(inputs[0], { target: { value: 'AncienPass1!' } });
    fireEvent.change(inputs[1], { target: { value: 'NouveauPass2026!' } });
    fireEvent.change(inputs[2], { target: { value: 'NouveauPass2026!' } });
    fireEvent.submit(inputs[0].closest('form')!);

    await waitFor(() => expect(settingsService.changePassword).toHaveBeenCalledWith({
      current_password: 'AncienPass1!', new_password: 'NouveauPass2026!',
    }));
  });

  it('le menu « Utilisateurs » ouvre l’onglet et permet d’activer un compte en attente', async () => {
    vi.mocked(settingsService.getUsers).mockResolvedValue(users as never);
    vi.mocked(settingsService.setUserActive).mockResolvedValue({ ...users[1], is_active: true } as never);
    renderAt({ pathname: '/settings', state: { activeTab: 'users' } });

    expect(await screen.findByText(/1 compte en attente d'activation/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Désactiver veve' })).toBeNull(); // pas sur son propre compte
    fireEvent.click(screen.getByRole('button', { name: 'Activer nouveau' }));
    await waitFor(() => expect(settingsService.setUserActive).toHaveBeenCalledWith(2, true));
  });

  it('ouvre l’onglet via ?tab=users (lien des notifications)', async () => {
    vi.mocked(settingsService.getUsers).mockResolvedValue(users as never);
    renderAt('/settings?tab=users');
    expect(await screen.findByText('nouveau')).toBeInTheDocument();
  });

  it('« administration » ouvre la maintenance', async () => {
    renderAt({ pathname: '/settings', state: { activeTab: 'administration' } });
    expect(await screen.findByText(/Zone de danger/i)).toBeInTheDocument();
  });
});
