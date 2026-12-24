import {useState} from 'react';
import {useQueryClient, useMutation, useQuery} from '@tanstack/react-query';
import {toast} from 'sonner';
import {
    Package,
    Layers,
    TrendingUp,
    DollarSign,
    Info,
    Box
} from 'lucide-react';
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogDescription
} from "@/components/ui/dialog";
import {Separator} from "@/components/ui/separator";
import { formatCurrency } from '@/lib/formatters';
import inventoryService from '@/services/inventoryService';
import purchasesService from '@/services/purchasesService';
import type {Product, ProductPayload, Category, Supplier, PackagingType}
from '@/types';
import { getApiErrorMessage } from '@/lib/utils';
import { PACKAGING_OPTIONS, unitsForPackaging, wholesalePriceError } from '@/lib/packaging';

interface ProductFormProps {
    isOpen: boolean;
    onClose: () => void;
    product?: Product; // For editing existing products
}

type ProductFormData = ReturnType<typeof buildFormData>;

function buildFormData(product?: Product) {
    return {
        name: product?.name || '',
        sku: product?.sku || '',
        category: product?.category?.toString() || '',
        supplier: product?.supplier?.toString() || '',
        description: product?.description || '',
        // Prix au détail
        purchase_price: product?.purchase_price?.toString() || '',
        selling_price: product?.selling_price?.toString() || '',
        // Prix de gros
        packaging_type: (product?.packaging_type || 'other') as PackagingType,
        units_per_box: product?.units_per_box?.toString() || '1',
        wholesale_purchase_price: product?.wholesale_purchase_price?.toString() || '',
        wholesale_selling_price: product?.wholesale_selling_price?.toString() || '',
        reorder_level: product?.reorder_level?.toString() || '5'
    };
}

function computeAutoWholesalePrice(formData: ProductFormData): string | null {
    const purchasePrice = parseFloat(formData.purchase_price) || 0;
    const unitsPerBox = parseInt(formData.units_per_box) || 1;
    const currentWholesalePrice = parseFloat(formData.wholesale_purchase_price) || 0;
    if (purchasePrice > 0 && unitsPerBox > 1 && currentWholesalePrice === 0) {
        return (purchasePrice * unitsPerBox).toFixed(2);
    }
    return null;
}

export function ProductForm({isOpen, onClose, product} : ProductFormProps) {
    const queryClient = useQueryClient();
    const isEditing = !!product;

    const [formData, setFormData] = useState(() => buildFormData(product));

    // Recharge le formulaire quand le produit édité change ou que la fenêtre se rouvre
    // (ajustement d'état pendant le rendu plutôt que dans un effet)
    const [syncedWith, setSyncedWith] = useState({ product, isOpen });
    if (syncedWith.product !== product || syncedWith.isOpen !== isOpen) {
        setSyncedWith({ product, isOpen });
        setFormData(buildFormData(product));
    }

    const {data: categories} = useQuery({
        queryKey: ['categories'],
        queryFn: () => inventoryService.getCategories()
    });

    const {data: suppliers} = useQuery({
        queryKey: ['suppliers'],
        queryFn: () => purchasesService.getSuppliers()
    });

    // Calcule automatiquement le prix d'achat en gros (prix unitaire x unités par colis)
    // tant qu'il n'a pas été saisi
    const autoWholesalePrice = computeAutoWholesalePrice(formData);
    if (autoWholesalePrice !== null) {
        setFormData(prev => ({ ...prev, wholesale_purchase_price: autoWholesalePrice }));
    }

    const mutation = useMutation({
        mutationFn: (productData: ProductPayload) => {
            if (isEditing && product) {
                return inventoryService.updateProduct(product.id, productData);
            }
            return inventoryService.createProduct(productData);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({queryKey: ['products']});
            queryClient.invalidateQueries({queryKey: ['dashboard-stats']});
            toast.success(isEditing ? "Produit mis à jour avec succès" : "Produit créé avec succès");
            onClose();
        },
        onError: (error: unknown) => {
            console.error('Mutation error:', error);
            const errorMessage = getApiErrorMessage(error) || "Une erreur est survenue lors de l'enregistrement";
            toast.error(errorMessage);
        }
    });

    const handleSubmit = (e : React.FormEvent) => {
        e.preventDefault();

        // Basic validation
        if (!formData.name.trim()) {
            toast.error("Le nom du produit est obligatoire");
            return;
        }

        if (!formData.category) {
            toast.error("Veuillez sélectionner une catégorie");
            return;
        }

        // Cohérence des prix de gros (prix d'un colis entier)
        if (wholesalePurchaseError || wholesaleSellingError) {
            toast.error("Prix de gros incohérents : un colis ne peut pas coûter moins qu'une unité.");
            return;
        }

        // Prepare data for API
        const apiData = {
            name: formData.name.trim(),
            sku: formData.sku.trim(),
            category: parseInt(formData.category),
            supplier: formData.supplier ? parseInt(formData.supplier) : null,
            description: formData.description,
            purchase_price: parseFloat(formData.purchase_price) || 0,
            selling_price: parseFloat(formData.selling_price) || 0,
            packaging_type: formData.packaging_type,
            units_per_box: parseInt(formData.units_per_box) || 1,
            wholesale_purchase_price: parseFloat(formData.wholesale_purchase_price) || 0,
            wholesale_selling_price: parseFloat(formData.wholesale_selling_price) || 0,
            reorder_level: parseInt(formData.reorder_level) || 5
        };

        // Final check for NaN values in numeric fields
        const numericFields : (keyof typeof apiData)[] = [
            'category',
            'purchase_price',
            'selling_price',
            'units_per_box',
            'wholesale_purchase_price',
            'wholesale_selling_price',
            'reorder_level'
        ];

        for (const field of numericFields) {
            if (apiData[field] !== null && isNaN(apiData[field] as number)) {
                toast.error(`Valeur invalide pour le champ: ${field}`);
                return;
            }
        }

        mutation.mutate(apiData);
    };

    const handleChange = (e : React.ChangeEvent < HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement >) => {
        const {name, value} = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value
        }));
    };


    // Le conditionnement standard fixe le nombre d'unités par colis
    const handlePackagingChange = (e : React.ChangeEvent<HTMLSelectElement>) => {
        const packaging = e.target.value as PackagingType;
        const units = unitsForPackaging(packaging);
        setFormData(prev => ({
            ...prev,
            packaging_type: packaging,
            units_per_box: units !== null ? units.toString() : prev.units_per_box
        }));
    };

    // Derivative values
    const purchasePrice = parseFloat(formData.purchase_price) || 0;
    const sellingPrice = parseFloat(formData.selling_price) || 0;
    const margin = sellingPrice - purchasePrice;

    const wholesalePurchasePrice = parseFloat(formData.wholesale_purchase_price) || 0;
    const wholesaleSellingPrice = parseFloat(formData.wholesale_selling_price) || 0;
    const wholesaleMargin = wholesaleSellingPrice - wholesalePurchasePrice;

    const unitsPerBox = parseInt(formData.units_per_box) || 1;
    const isStandardPackaging = unitsForPackaging(formData.packaging_type) !== null;
    const wholesalePurchaseError = wholesalePriceError(wholesalePurchasePrice, purchasePrice, unitsPerBox);
    const wholesaleSellingError = wholesalePriceError(wholesaleSellingPrice, sellingPrice, unitsPerBox);
    const referencePurchase = purchasePrice * unitsPerBox;
    const referenceSelling = sellingPrice * unitsPerBox;

    return (
        <Dialog open={isOpen}
            onOpenChange={onClose}>
            <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col bg-muted border-none p-0 overflow-hidden rounded-3xl">
                <div className="bg-linear-to-br from-card via-slate-800 to-muted p-8 text-foreground relative shrink-0 overflow-hidden">
                    {/* Decorative background elements */}
                    <div className="absolute top-0 right-0 w-96 h-96 bg-primary/10 rounded-full blur-3xl -mr-32 -mt-32 pointer-events-none"/>
                    <div className="absolute bottom-0 left-0 w-64 h-64 bg-primary/10 rounded-full blur-3xl -ml-20 -mb-20 pointer-events-none"/>

                    <div className="relative z-10 flex items-center gap-4 mb-2">
                        <div className="bg-muted p-2.5 rounded-xl backdrop-blur-sm border border-border">
                            <Box className="h-6 w-6 text-primary"/>
                        </div>
                        <DialogHeader className="p-0">
                            <DialogTitle className="text-3xl font-black tracking-tight">
                                {
                                isEditing ? 'Modifier le Produit' : 'Nouveau Produit'
                            } </DialogTitle>
                            <DialogDescription className="text-muted-foreground font-medium sticky top-0">
                                Configurez les détails et les prix de votre produit
                            </DialogDescription>
                        </DialogHeader>
                    </div>
                </div>

                <form onSubmit={handleSubmit}
                    className="flex-1 overflow-y-auto p-8 space-y-8 custom-scrollbar">
                    {/* Basic Information */}
                    <section className="space-y-4">
                        <div className="flex items-center gap-2 mb-2">
                            <Info className="h-5 w-5 text-primary"/>
                            <h3 className="text-lg font-bold text-foreground">Informations Générales</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label htmlFor="name" className="text-xs font-black uppercase tracking-widest text-muted-foreground">Nom du produit *</Label>
                                <Input id="name" name="name"
                                    value={
                                        formData.name
                                    }
                                    onChange={handleChange}
                                    required
                                    placeholder="ex: Laptop HP ProBook 450"
                                    className="h-12 rounded-xl border-border focus:ring-primary/20"/>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="sku" className="text-xs font-black uppercase tracking-widest text-muted-foreground">Code SKU *</Label>
                                <Input id="sku" name="sku"
                                    value={
                                        formData.sku
                                    }
                                    onChange={handleChange}
                                    required
                                    placeholder="ex: LHP-001"
                                    className="h-12 rounded-xl border-border font-mono focus:ring-primary/20"/>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label htmlFor="category" className="text-xs font-black uppercase tracking-widest text-muted-foreground">Catégorie *</Label>
                                <select id="category" name="category" title="Sélectionner une catégorie"
                                    value={
                                        formData.category
                                    }
                                    onChange={handleChange}
                                    required
                                    className="flex h-12 w-full rounded-xl border border-border bg-card px-4 py-1 text-sm shadow-sm transition-colors outline-none focus:ring-2 focus:ring-primary/20">
                                    <option value="">Sélectionner une catégorie</option>
                                    {
                                    categories ?. results ?. map((cat : Category) => (
                                        <option key={
                                                cat.id
                                            }
                                            value={
                                                cat.id
                                        }>
                                            {
                                            cat.name
                                        }</option>
                                    ))
                                } </select>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="supplier" className="text-xs font-black uppercase tracking-widest text-muted-foreground">Fournisseur</Label>
                                <select id="supplier" name="supplier" title="Sélectionner un fournisseur"
                                    value={
                                        formData.supplier
                                    }
                                    onChange={handleChange}
                                    className="flex h-12 w-full rounded-xl border border-border bg-card px-4 py-1 text-sm shadow-sm transition-colors outline-none focus:ring-2 focus:ring-primary/20">
                                    <option value="">Sélectionner un fournisseur</option>
                                    {
                                    suppliers ?. results ?. map((sup : Supplier) => (
                                        <option key={
                                                sup.id
                                            }
                                            value={
                                                sup.id
                                        }>
                                            {
                                            sup.name
                                        }</option>
                                    ))
                                } </select>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="description" className="text-xs font-black uppercase tracking-widest text-muted-foreground">Description</Label>
                            <textarea id="description" name="description"
                                value={
                                    formData.description
                                }
                                onChange={handleChange}
                                rows={3}
                                placeholder="Description détaillée du produit..."
                                className="flex w-full rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-sm transition-colors outline-none resize-none focus:ring-2 focus:ring-primary/20"/>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="reorder_level" className="text-xs font-black uppercase tracking-widest text-muted-foreground">Seuil de Réapprovisionnement (Alerte Stock)</Label>
                            <div className="relative group max-w-xs">
                                <div className="absolute left-4 top-1/2 -translate-y-1/2 h-8 w-8 bg-muted rounded-lg flex items-center justify-center text-muted-foreground font-bold group-focus-within:bg-destructive/15 group-focus-within:text-destructive transition-colors">
                                    <TrendingUp className="h-4 w-4"/>
                                </div>
                                <Input id="reorder_level" name="reorder_level" type="number" min="0"
                                    value={
                                        formData.reorder_level
                                    }
                                    onChange={handleChange}
                                    required
                                    placeholder="5"
                                    className="pl-14 h-12 font-bold rounded-xl border-border focus:ring-4 focus:ring-destructive/10 transition-all"/>
                            </div>
                            <p className="text-[10px] text-muted-foreground font-medium">Le produit passera en statut "Faible" quand le stock atteindra ce nombre.</p>
                        </div>
                    </section>

                    <Separator className="bg-border"/> {/* Pricing Grid */}
                    {/* Pricing Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        {/* Retail Pricing */}
                        <div className="space-y-6">
                            <div className="flex items-center gap-2">
                                <div className="bg-primary/15 p-2 rounded-lg">
                                    <Package className="h-5 w-5 text-primary"/>
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-foreground leading-none">Vente au Détail</h3>
                                    <p className="text-xs text-muted-foreground font-medium mt-1">Configuration prix unitaire</p>
                                </div>
                            </div>
                            <div className="bg-card p-6 rounded-3xl border border-border shadow-sm space-y-6 hover:shadow-md transition-shadow">
                                <div className="space-y-2">
                                    <Label htmlFor="purchase_price" className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                        Prix d'achat unitaire
                                        <span className="text-destructive">*</span>
                                    </Label>
                                    <div className="relative group">
                                        <div className="absolute left-4 top-1/2 -translate-y-1/2 h-8 w-8 bg-muted rounded-lg flex items-center justify-center text-muted-foreground font-bold group-focus-within:bg-primary/15 group-focus-within:text-primary transition-colors">
                                            <DollarSign className="h-4 w-4"/>
                                        </div>
                                        <Input id="purchase_price" name="purchase_price" type="number" step="0.01"
                                            value={
                                                formData.purchase_price
                                            }
                                            onChange={handleChange}
                                            required
                                            placeholder="0.00"
                                            className="pl-14 h-14 text-lg font-bold rounded-2xl border-border focus:ring-4 focus:ring-primary/10 transition-all bg-muted/50"/>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="selling_price" className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                        Prix de vente unitaire
                                        <span className="text-destructive">*</span>
                                    </Label>
                                    <div className="relative group">
                                        <div className="absolute left-4 top-1/2 -translate-y-1/2 h-8 w-8 bg-muted rounded-lg flex items-center justify-center text-muted-foreground font-bold group-focus-within:bg-primary/15 group-focus-within:text-primary transition-colors">
                                            <TrendingUp className="h-4 w-4"/>
                                        </div>
                                        <Input id="selling_price" name="selling_price" type="number" step="0.01"
                                            value={
                                                formData.selling_price
                                            }
                                            onChange={handleChange}
                                            required
                                            placeholder="0.00"
                                            className="pl-14 h-14 text-lg font-bold rounded-2xl border-border focus:ring-4 focus:ring-primary/10 transition-all bg-muted/50"/>
                                    </div>
                                </div>
                                <div className="bg-success/10 p-5 rounded-2xl flex justify-between items-center group border border-success">
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-black uppercase tracking-widest text-success/70">Marge calculée</span>
                                        <span className="text-xs font-medium text-success mt-0.5">Bénéfice par unité</span>
                                    </div>
                                    <span className="text-2xl font-black text-success tracking-tight">
                                        {
                                        formatCurrency(margin)
                                    }</span>
                                </div>
                            </div>
                        </div>

                        {/* Wholesale Pricing */}
                        <div className="space-y-6">
                            <div className="flex items-center gap-2">
                                <div className="bg-primary/15 p-2 rounded-lg">
                                    <Layers className="h-5 w-5 text-primary"/>
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-foreground leading-none">Vente en Gros</h3>
                                    <p className="text-xs text-muted-foreground font-medium mt-1">Configuration par colis</p>
                                </div>
                            </div>
                            <div className="bg-card p-6 rounded-3xl border border-border shadow-sm space-y-6 hover:shadow-md transition-shadow relative overflow-hidden">
                                {/* Decorative background element */}
                                <div className="absolute -top-10 -right-10 w-32 h-32 bg-primary/10 rounded-full blur-3xl opacity-50 pointer-events-none"/>

                                <div className="space-y-2 relative">
                                    <Label htmlFor="packaging_type" className="text-xs font-black uppercase tracking-widest text-muted-foreground">
                                        Conditionnement
                                    </Label>
                                    <select id="packaging_type" name="packaging_type" title="Type de conditionnement"
                                        value={formData.packaging_type}
                                        onChange={handlePackagingChange}
                                        className="flex h-12 w-full rounded-xl border border-border bg-card px-4 py-1 text-sm font-bold shadow-sm transition-colors outline-none focus:ring-2 focus:ring-primary/20">
                                        {PACKAGING_OPTIONS.map(option => (
                                            <option key={option.value} value={option.value}>{option.label}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="space-y-2 relative">
                                    <Label htmlFor="units_per_box" className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                        Unités par colis
                                        <span className="text-primary">(Composition)</span>
                                    </Label>
                                    <div className="relative group">
                                        <div className="absolute left-4 top-1/2 -translate-y-1/2 h-8 w-8 bg-muted rounded-lg flex items-center justify-center text-muted-foreground font-bold group-focus-within:bg-primary/15 group-focus-within:text-primary transition-colors">
                                            <Box className="h-4 w-4"/>
                                        </div>
                                        <Input id="units_per_box" name="units_per_box" type="number" min="1"
                                            value={
                                                formData.units_per_box
                                            }
                                            onChange={handleChange}
                                            disabled={isStandardPackaging}
                                            title={isStandardPackaging ? "Fixé par le conditionnement" : undefined}
                                            placeholder="1"
                                            className="pl-14 disabled:opacity-70 disabled:cursor-not-allowed h-14 text-lg font-bold rounded-2xl border-border focus:ring-4 focus:ring-primary/10 transition-all bg-muted/50"/>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 relative">
                                    <div className="space-y-2">
                                        <Label htmlFor="wholesale_purchase_price" className="text-xs font-black uppercase tracking-widest text-muted-foreground">Achat (Gros)</Label>
                                        <Input id="wholesale_purchase_price" name="wholesale_purchase_price" type="number" step="0.01"
                                            value={
                                                formData.wholesale_purchase_price
                                            }
                                            onChange={handleChange}
                                            placeholder="0.00"
                                            aria-invalid={!!wholesalePurchaseError}
                                            className="h-12 font-bold rounded-xl border-border focus:ring-2 focus:ring-primary/20 bg-muted/50 aria-invalid:border-destructive"/>
                                        {wholesalePurchaseError ? (
                                            <p className="text-[11px] font-semibold text-destructive">{wholesalePurchaseError}</p>
                                        ) : null}
                                        {unitsPerBox > 1 && purchasePrice > 0 ? (
                                            <p className="text-[11px] text-muted-foreground">Référence : {formatCurrency(referencePurchase)} ({unitsPerBox} × {formatCurrency(purchasePrice)})</p>
                                        ) : null}
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="wholesale_selling_price" className="text-xs font-black uppercase tracking-widest text-muted-foreground">Vente (Gros)</Label>
                                        <Input id="wholesale_selling_price" name="wholesale_selling_price" type="number" step="0.01"
                                            value={
                                                formData.wholesale_selling_price
                                            }
                                            onChange={handleChange}
                                            placeholder="0.00"
                                            aria-invalid={!!wholesaleSellingError}
                                            className="h-12 font-bold rounded-xl border-border focus:ring-2 focus:ring-primary/20 bg-muted/50 aria-invalid:border-destructive"/>
                                        {wholesaleSellingError ? (
                                            <p className="text-[11px] font-semibold text-destructive">{wholesaleSellingError}</p>
                                        ) : null}
                                        {unitsPerBox > 1 && sellingPrice > 0 ? (
                                            <p className="text-[11px] text-muted-foreground">Référence : {formatCurrency(referenceSelling)} ({unitsPerBox} × {formatCurrency(sellingPrice)})</p>
                                        ) : null}
                                    </div>
                                </div>
                                <div className="bg-primary/10 p-5 rounded-2xl flex justify-between items-center border border-primary relative">
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-black uppercase tracking-widest text-primary/70">Marge Gros</span>
                                        <span className="text-xs font-medium text-primary mt-0.5">Bénéfice par colis</span>
                                    </div>
                                    <span className="text-2xl font-black text-primary tracking-tight">
                                        {
                                        formatCurrency(wholesaleMargin)
                                    }</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <DialogFooter className="bg-card -m-8 mt-8 p-8 border-t border-border flex items-center justify-end gap-3">
                        <Button type="button" variant="ghost"
                            onClick={onClose}
                            className="h-12 px-8 font-bold text-muted-foreground hover:bg-muted rounded-xl">
                            Annuler
                        </Button>
                        <Button type="submit"
                            disabled={
                                mutation.isPending
                            }
                            className="h-12 px-10 bg-primary hover:bg-primary text-primary-foreground font-black rounded-xl shadow-xl shadow-primary/20">
                            {
                            mutation.isPending ? "Enregistrement..." : (isEditing ? "Mettre à jour le produit" : "Créer le produit")
                        } </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
