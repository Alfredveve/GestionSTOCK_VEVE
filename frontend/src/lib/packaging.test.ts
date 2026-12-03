import { describe, it, expect } from 'vitest';
import { quantityInUnits, unitsForPackaging, wholesalePriceError } from './packaging';

describe('conditionnements', () => {
    it('applique les règles du dépôt', () => {
        expect(unitsForPackaging('carton')).toBe(12);
        expect(unitsForPackaging('crate')).toBe(24);
        expect(unitsForPackaging('pack')).toBe(12);
        expect(unitsForPackaging('unit')).toBe(1);
        expect(unitsForPackaging('other')).toBeNull();
    });

    it('convertit les colis en unités', () => {
        expect(quantityInUnits(3, true, 24)).toBe(72);
        expect(quantityInUnits(3, false, 24)).toBe(3);
        expect(quantityInUnits(2, true, 0)).toBe(2);
    });

    it("refuse un prix de colis inférieur au prix d'une unité", () => {
        expect(wholesalePriceError(10000, 12000, 12)).not.toBeNull();
        expect(wholesalePriceError(144000, 12000, 12)).toBeNull();
        expect(wholesalePriceError(500, 1000, 1)).toBeNull();
        expect(wholesalePriceError(0, 1000, 12)).toBeNull();
    });
});
