import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import inventoryService from '@/services/inventoryService';
import salesService from '@/services/salesService';
import { Card } from '@/components/ui/card';

import { Search, RefreshCw } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

import type { Product, PointOfSale, PaginatedResponse } from '@/types';
import { cn } from '@/lib/utils';

import { useSearchParams } from 'react-router-dom';
import { ArrowLeftRight } from 'lucide-react';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';

import { toast } from 'sonner';

interface MovementFormTabProps {
  allProducts?: PaginatedResponse<Product>;
  isLoadingAllProducts: boolean;
  isErrorProducts: boolean;
}

// Onglet « Mouvements » : formulaire d'enregistrement d'une entrée, sortie ou transfert
export function MovementFormTab({ allProducts, isLoadingAllProducts, isErrorProducts }: MovementFormTabProps) {
  const [, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  // Form State
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [movementFormType, setMovementFormType] = useState<'entry' | 'exit' | 'transfer'>('entry');
  const [quantity, setQuantity] = useState<string>('');
  const [reference, setReference] = useState<string>('');
  const [fromPosId, setFromPosId] = useState<string>('');
  const [toPosId, setToPosId] = useState<string>('');
  const [operationDate, setOperationDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [productSearch, setProductSearch] = useState('');

  const { data: pointsOfSale } = useQuery({
    queryKey: ['points-of-sale'],
    queryFn: () => salesService.getPointsOfSale(),
  });

  const createMovementMutation = useMutation({
    mutationFn: (data: { 
      product: number; 
      quantity: number; 
      movement_type: string; 
      from_point_of_sale: number;
      to_point_of_sale?: number;
      reference?: string;
      created_at?: string;
    }) => inventoryService.createStockMovement(data),
    onSuccess: () => {
      toast.success('Mouvement enregistré avec succès');
      queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
      queryClient.invalidateQueries({ queryKey: ['products-stock'] });
      queryClient.invalidateQueries({ queryKey: ['products-all-for-dropdown'] });
      // Reset form
      setQuantity('');
      setReference('');
      setSelectedProductId('');
      setFromPosId('');
      setToPosId('');
      // Redirect to history
      setSearchParams({ tab: 'history' });
    },
    onError: (error) => {
      toast.error('Erreur lors de l\'enregistrement du mouvement');
      console.error(error);
    }
  });

  const handleRecordMovement = () => {
    if (!selectedProductId || !quantity || !fromPosId) {
      toast.error('Veuillez remplir tous les champs obligatoires (Produit, Quantité, Magasin Source)');
      return;
    }
    
    if (movementFormType === 'transfer' && !toPosId) {
      toast.error('Veuillez sélectionner un magasin de destination pour le transfert');
      return;
    }

    createMovementMutation.mutate({
      product: parseInt(selectedProductId),
      quantity: parseFloat(quantity),
      movement_type: movementFormType,
      from_point_of_sale: parseInt(fromPosId),
      to_point_of_sale: movementFormType === 'transfer' ? parseInt(toPosId) : undefined,
      reference: reference || undefined,
      created_at: operationDate ? `${operationDate}T12:00:00Z` : undefined
    });
  };

  // Filter products for the dropdown based on search
  const filteredProducts = allProducts?.results?.filter((p: Product) => {
    // Always include the currently selected product if it exists
    if (selectedProductId && p.id.toString() === selectedProductId) return true;
    
    if (!productSearch) return true;
    
    const search = productSearch.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const name = (p.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const sku = (p.sku || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    
    return name.includes(search) || sku.includes(search);
  }) || [];

  return (
          <div className="max-w-2xl mx-auto">
             <Card className="border-border/10 bg-linear-to-b from-card to-black backdrop-blur-2xl shadow-2xl p-8">
               <div className="flex items-center gap-4 mb-8">
                  <div className="h-12 w-12 rounded-2xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
                     <ArrowLeftRight className="h-6 w-6 text-foreground" />
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-foreground">Nouveau Mouvement</h2>
                    <p className="text-muted-foreground text-xs sm:text-sm">Enregistrez une entrée ou une sortie de stock</p>
                  </div>
               </div>

               <div className="space-y-6">
                 <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 bg-black/40 rounded-xl border border-border/10 h-auto sm:h-14">
                    <button 
                    onClick={() => setMovementFormType('entry')}
                    className={cn(
                        "rounded-lg py-2 sm:py-0 text-[10px] font-bold uppercase tracking-wider transition-all",
                        movementFormType === 'entry' ? "bg-success text-success-foreground shadow-lg" : "text-muted-foreground hover:text-foreground"
                    )}
                    >
                        Entrée
                    </button>
                    <button 
                    onClick={() => setMovementFormType('exit')}
                    className={cn(
                        "rounded-lg py-2 sm:py-0 text-[10px] font-bold uppercase tracking-wider transition-all",
                        movementFormType === 'exit' ? "bg-destructive text-destructive-foreground shadow-lg" : "text-muted-foreground hover:text-foreground"
                    )}
                    >
                        Sortie
                    </button>
                    <button 
                    onClick={() => setMovementFormType('transfer')}
                    className={cn(
                        "rounded-lg py-2 sm:py-0 text-[10px] font-bold uppercase tracking-wider transition-all",
                        movementFormType === 'transfer' ? "bg-primary text-primary-foreground shadow-lg" : "text-muted-foreground hover:text-primary-foreground"
                    )}
                    >
                        Transfert
                    </button>
                 </div>

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label className="text-foreground font-bold uppercase text-[10px] tracking-widest pl-1">Rechercher / Sélectionner un produit</Label>
                      <div className="relative group/search">
                         <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within/search:text-primary transition-colors" />
                         <Input 
                           placeholder="Taper le nom ou SKU..." 
                           value={productSearch}
                           onChange={(e) => setProductSearch(e.target.value)}
                           className="h-12 pl-11 bg-muted/50 border-border text-foreground rounded-xl focus:ring-primary/50 mb-2 border-dashed"
                         />
                      </div>
                      <Select 
                        value={selectedProductId} 
                        onValueChange={setSelectedProductId}
                        disabled={isLoadingAllProducts}
                      >
                        <SelectTrigger className="h-14 bg-muted/50 border-border text-foreground rounded-xl focus:ring-primary/50">
                          <SelectValue placeholder={
                            isLoadingAllProducts ? "Chargement des produits..." : 
                            isErrorProducts ? "Erreur de chargement" : 
                            "Choisir un produit..."
                          } />
                        </SelectTrigger>
                        <SelectContent className="bg-foreground border-border/10 text-background max-h-[300px]">
                          {isLoadingAllProducts ? (
                            <div className="p-4 text-center text-muted-foreground text-sm flex items-center justify-center gap-2">
                              <RefreshCw className="h-4 w-4 animate-spin" />
                              Chargement...
                            </div>
                          ) : isErrorProducts ? (
                            <div className="p-4 text-center text-destructive text-sm">
                              Erreur lors du chargement des produits
                            </div>
                          ) : filteredProducts.length === 0 ? (
                            <div className="p-4 text-center text-muted-foreground text-sm">
                              {productSearch ? "Aucun produit correspondant" : "Aucun produit trouvé"}
                            </div>
                          ) : (
                            filteredProducts.map((p: Product) => (
                              <SelectItem key={p.id} value={p.id.toString()}>
                                <div className="flex flex-col">
                                  <span className="font-semibold">{p.name}</span>
                                  <span className="text-[10px] text-muted-foreground font-mono">{p.sku} | Stock: {p.current_stock}</span>
                                </div>
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                 <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                       <Label className="text-foreground font-bold uppercase text-[10px] tracking-widest pl-1">
                        {movementFormType === 'transfer' ? 'Magasin Source' : 'Magasin'}
                       </Label>
                       <Select value={fromPosId} onValueChange={setFromPosId}>
                          <SelectTrigger className="h-14 bg-muted/50 border-border text-foreground rounded-xl focus:ring-primary/50">
                            <SelectValue placeholder="Choisir..." />
                          </SelectTrigger>
                          <SelectContent className="bg-foreground border-border/10 text-background">
                            {pointsOfSale?.results?.map((pos: PointOfSale) => (
                              <SelectItem key={pos.id} value={pos.id.toString()}>{pos.name}</SelectItem>
                            ))}
                          </SelectContent>
                       </Select>
                    </div>

                    {movementFormType === 'transfer' ? (
                       <div className="space-y-2">
                        <Label className="text-foreground font-bold uppercase text-[10px] tracking-widest pl-1">Magasin Destination</Label>
                        <Select value={toPosId} onValueChange={setToPosId}>
                           <SelectTrigger className="h-14 bg-muted/50 border-border text-foreground rounded-xl focus:ring-primary/50">
                             <SelectValue placeholder="Dest..." />
                           </SelectTrigger>
                           <SelectContent className="bg-foreground border-border/10 text-background">
                             {pointsOfSale?.results?.filter((pos: PointOfSale) => pos.id.toString() !== fromPosId).map((pos: PointOfSale) => (
                               <SelectItem key={pos.id} value={pos.id.toString()}>{pos.name}</SelectItem>
                             ))}
                           </SelectContent>
                        </Select>
                       </div>
                    ) : (
                      <div className="space-y-2">
                        <Label className="text-foreground font-bold uppercase text-[10px] tracking-widest pl-1">Quantité</Label>
                        <Input 
                          type="number" 
                          placeholder="0" 
                          value={quantity}
                          onChange={(e) => setQuantity(e.target.value)}
                          className="h-14 bg-muted/50 border-border text-foreground rounded-xl focus:ring-primary/50 text-xl font-bold text-center" 
                        />
                      </div>
                    )}
                 </div>

                 {movementFormType === 'transfer' && (
                    <div className="space-y-2">
                       <Label className="text-foreground font-bold uppercase text-[10px] tracking-widest pl-1">Quantité à transférer</Label>
                       <Input 
                        type="number" 
                        placeholder="0" 
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className="h-14 bg-muted/50 border-border text-foreground rounded-xl focus:ring-primary/50 text-xl font-bold text-center" 
                       />
                    </div>
                 )}

                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label className="text-foreground font-bold uppercase text-[10px] tracking-widest pl-1">Date de l'opération</Label>
                        <Input 
                          type="date" 
                          value={operationDate}
                          onChange={(e) => setOperationDate(e.target.value)}
                          className="h-12 sm:h-14 bg-muted/50 border-border text-foreground rounded-xl focus:ring-primary/50" 
                        />
                    </div>
                    <div className="space-y-2">
                       <Label className="text-foreground font-bold uppercase text-[10px] tracking-widest pl-1">Référence / Commande</Label>
                       <Input 
                         placeholder="Ex: INV-2024-001" 
                         value={reference}
                         onChange={(e) => setReference(e.target.value)}
                         className="h-12 sm:h-14 bg-muted/50 border-border text-foreground rounded-xl focus:ring-primary/50" 
                       />
                    </div>
                 </div>

                 <div className="pt-4">
                    <Button 
                      onClick={handleRecordMovement}
                      disabled={createMovementMutation.isPending}
                      className="w-full h-14 bg-primary hover:bg-primary text-primary-foreground rounded-2xl font-black text-lg shadow-xl shadow-primary/20 transition-all active:scale-[0.98]"
                    >
                      {createMovementMutation.isPending ? "Enregistrement..." : (
                        movementFormType === 'transfer' ? "Confirmer le transfert" : "Enregistrer le mouvement"
                      )}
                    </Button>
                    <p className="text-center text-muted-foreground text-[10px] mt-4 uppercase tracking-[0.2em] font-medium">L'inventaire sera mis à jour en temps réel</p>
                 </div>
               </div>
             </Card>
          </div>
  );
}
