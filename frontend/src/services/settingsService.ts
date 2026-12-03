import api from './api';

/** Paramètres tels que définis côté serveur (inventory.models.Settings). */
export interface Settings {
  id?: number;
  company_name: string;
  language: 'fr' | 'en';
  currency: 'GNF';
  default_order_type: 'retail' | 'wholesale';
  email_notifications: boolean;
  daily_reports: boolean;
  new_customer_notifications: boolean;
  smart_rounding: boolean;
}

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
}

/** Compte utilisateur tel que listé dans Paramètres > Utilisateurs. */
export interface ManagedUser {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  is_superuser: boolean;
  is_staff: boolean;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;
}

const settingsService = {
  getSettings: async (): Promise<Settings> => {
    const response = await api.get('settings/current/');
    return response.data;
  },

  updateSettings: async (data: Partial<Settings>): Promise<Settings> => {
    const response = await api.patch('settings/current/', data);
    return response.data;
  },

  changePassword: async (data: ChangePasswordPayload): Promise<{ message: string }> => {
    const response = await api.post('users/change_password/', data);
    return response.data;
  },

  getUsers: async (): Promise<ManagedUser[]> => {
    const response = await api.get('users/', { params: { page_size: 1000 } });
    return Array.isArray(response.data) ? response.data : (response.data.results || []);
  },

  setUserActive: async (id: number, isActive: boolean): Promise<ManagedUser> => {
    const response = await api.post(`users/${id}/set_active/`, { is_active: isActive });
    return response.data;
  },

  resetApplication: async (): Promise<{ success: boolean; message: string }> => {
    const response = await api.post('settings/reset_application/');
    return response.data;
  },
};


export default settingsService;
