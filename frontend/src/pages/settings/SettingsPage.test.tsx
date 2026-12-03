import { screen, fireEvent, waitFor } from '@testing-library/react';
import { render } from '@/tests/test-utils';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SettingsPage } from './SettingsPage';
import settingsService from '@/services/settingsService';

vi.mock('@/services/settingsService', () => ({
  default: {
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    changePassword: vi.fn(),
    resetApplication: vi.fn(),
  },
}));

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
    fireEvent.click(await screen.findByRole('button', { name: 'Changer' }));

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
});
