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

  resetApplication: async (): Promise<{ success: boolean; message: string }> => {
    const response = await api.post('settings/reset_application/');
    return response.data;
  },
};


export default settingsService;
