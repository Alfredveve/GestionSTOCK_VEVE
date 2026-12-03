import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Extrait le message d'erreur renvoyé par l'API (axios), s'il existe.
 * Retourne undefined si l'erreur ne contient pas de message exploitable.
 */
export function getApiErrorMessage(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('response' in error)) return undefined;
  const data = (error as { response?: { data?: unknown } }).response?.data;
  if (typeof data !== 'object' || data === null) return undefined;
  const { error: err, detail, message } = data as { error?: unknown; detail?: unknown; message?: unknown };
  const found = [err, detail, message].find((v): v is string => typeof v === 'string' && v.length > 0);
  if (found) return found;
  // Erreurs de validation DRF par champ : { champ: ["message", ...] } ou { non_field_errors: [...] }
  for (const value of Object.values(data as Record<string, unknown>)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === 'string' && first.length > 0) return first;
  }
  return undefined;
}

/** Message de l'erreur JavaScript, ou chaîne vide. */
export function getErrorText(error: unknown): string {
  return error instanceof Error ? error.message : '';
}

export const formatCurrency = (amount: string | number) => {
  return new Intl.NumberFormat('fr-GN', {
    maximumFractionDigits: 0
  }).format(Number(amount)) + ' GNF';
};

/** Déclenche le téléchargement d'un fichier reçu de l'API (Blob). */
export function downloadBlob(data: Blob, filename: string, type?: string): void {
  const blob = type ? new Blob([data], { type }) : data;
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
