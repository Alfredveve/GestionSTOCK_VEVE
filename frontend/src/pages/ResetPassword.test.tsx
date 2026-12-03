import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ResetPassword } from './ResetPassword';

const confirmResetPassword = vi.fn();
const logout = vi.fn();
vi.mock('@/store/authStore', () => ({
    useAuthStore: () => ({ confirmResetPassword, logout }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function renderPage() {
    return render(
        <MemoryRouter initialEntries={['/reset-password/MQ/abc-123']}>
            <Routes>
                <Route path="/reset-password/:uid/:token" element={<ResetPassword />} />
            </Routes>
        </MemoryRouter>
    );
}

function fill(password: string, confirm: string) {
    fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), { target: { value: password } });
    fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), { target: { value: confirm } });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }));
}

describe('ResetPassword', () => {
    beforeEach(() => vi.clearAllMocks());

    it('refuse deux mots de passe différents sans appeler le serveur', () => {
        renderPage();
        fill('Nouveau2026!x', 'Autre2026!y');
        expect(screen.getByRole('alert')).toHaveTextContent('ne correspondent pas');
        expect(confirmResetPassword).not.toHaveBeenCalled();
    });

    it('envoie uid, jeton et nouveau mot de passe puis propose de se connecter', async () => {
        confirmResetPassword.mockResolvedValueOnce(undefined);
        renderPage();
        fill('Nouveau2026!x', 'Nouveau2026!x');
        await waitFor(() => expect(confirmResetPassword).toHaveBeenCalledWith('MQ', 'abc-123', 'Nouveau2026!x'));
        expect(await screen.findByRole('button', { name: 'Se connecter' })).toBeInTheDocument();
        expect(logout).toHaveBeenCalled();
    });

    it("affiche l'erreur du serveur (lien expiré)", async () => {
        confirmResetPassword.mockRejectedValueOnce({
            isAxiosError: true,
            response: { data: { token: ['Ce lien est invalide ou a expiré. Refaites une demande.'] } },
        });
        renderPage();
        fill('Nouveau2026!x', 'Nouveau2026!x');
        expect(await screen.findByRole('alert')).toHaveTextContent('invalide ou a expiré');
    });
});
