import type { PackagingType } from '@/types';

/**
 * Conditionnements standards du dépôt de boissons.
 * Doit rester aligné avec Product.PACKAGING_UNITS côté backend.
 */
export const PACKAGING_OPTIONS: { value: PackagingType; label: string; units: number | null }[] = [
    { value: 'carton', label: 'Carton (12 bouteilles)', units: 12 },
    { value: 'crate', label: 'Casier (24 bouteilles)', units: 24 },
    { value: 'pack', label: 'Paquet (12 canettes)', units: 12 },
    { value: 'unit', label: 'Unité seule', units: 1 },
    { value: 'other', label: 'Autre (saisie libre)', units: null },
];

/** Nombre d'unités imposé par un conditionnement standard, ou null pour « Autre ». */
export function unitsForPackaging(type: PackagingType): number | null {
    return PACKAGING_OPTIONS.find(o => o.value === type)?.units ?? null;
}

/**
 * Un prix « gros » est le prix d'un colis entier : il ne peut pas être inférieur
 * au prix d'une seule unité. Retourne un message d'erreur, ou null si le prix est cohérent.
 */
export function wholesalePriceError(boxPrice: number, unitPrice: number, unitsPerBox: number): string | null {
    if (unitsPerBox <= 1 || boxPrice <= 0 || unitPrice <= 0) return null;
    if (boxPrice < unitPrice) {
        return `Prix d'un colis de ${unitsPerBox} unités : il ne peut pas être inférieur au prix d'une unité.`;
    }
    return null;
}

/** Quantité réelle en unités d'une ligne de panier (colis x unités si vente en gros). */
export function quantityInUnits(quantity: number, isWholesale: boolean, unitsPerBox: number): number {
    return isWholesale ? quantity * Math.max(unitsPerBox || 1, 1) : quantity;
}
