import type { Dispatch, SetStateAction } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Box, CheckCircle2, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { PaginatedResponse, Product } from '@/types';

export interface StockStatusTabProps {
  products?: PaginatedResponse<Product>;
  isLoadingProducts: boolean;
  stockPage: number;
  setStockPage: Dispatch<SetStateAction<number>>;
}

// Onglet « État » : indicateurs de stock et tableau paginé des produits
export function StockStatusTab({ products, isLoadingProducts, stockPage, setStockPage }: StockStatusTabProps) {
  return (
    <>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
           {/* Stats here if needed */}
           <Card className="bg-linear-to-br from-card to-muted border-border/5 shadow-xl">
              <CardContent className="p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">Stock Global</p>
                  <div className="text-3xl font-bold text-foreground mt-1">
                    {products?.results?.reduce((acc: number, p: Product) => acc + (p.current_stock || 0), 0) || 0}
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center border border-primary/20">
                  <Box className="h-6 w-6 text-primary" />
                </div>
              </CardContent>
            </Card>
            <Card className="bg-linear-to-br from-card to-muted border-border/5 shadow-xl">
              <CardContent className="p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">Alertes Stock Faible</p>
                  <div className="text-3xl font-bold text-warning mt-1">
                    {products?.results?.filter((p: Product) => p.current_stock <= p.reorder_level && p.current_stock > 0).length || 0}
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-warning/10 flex items-center justify-center border border-warning/20">
                  <AlertTriangle className="h-6 w-6 text-warning" />
                </div>
              </CardContent>
            </Card>
            <Card className="bg-linear-to-br from-card to-muted border-border/5 shadow-xl">
              <CardContent className="p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">Ruptures de Stock</p>
                  <div className="text-3xl font-bold text-destructive mt-1">
                    {products?.results?.filter((p: Product) => p.current_stock === 0).length || 0}
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center border border-destructive/20">
                  <X className="h-6 w-6 text-destructive" />
                </div>
              </CardContent>
            </Card>
        </div>

        <Card className="border-border/10 bg-linear-to-b from-gray-900/90 to-black/90 backdrop-blur-2xl shadow-2xl overflow-hidden">
          <CardContent className="p-0">
             <Table>
              <TableHeader className="bg-muted/50 border-b border-border">
                <TableRow className="hover:bg-transparent border-none">
                  <TableHead className="py-4 pl-4 sm:pl-6 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-foreground">Produit</TableHead>
                  <TableHead className="hidden sm:table-cell py-4 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-foreground">SKU</TableHead>
                  <TableHead className="py-4 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-foreground text-center sm:text-left">Stock</TableHead>
                  <TableHead className="hidden md:table-cell py-4 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-foreground">Analyse</TableHead>
                  <TableHead className="py-4 pr-4 sm:pr-6 text-right text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-foreground">Statut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoadingProducts ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i} className="border-border/5">
                      <TableCell className="pl-4 sm:pl-6"><div className="h-4 w-32 sm:w-48 bg-muted/50 animate-pulse rounded" /></TableCell>
                      <TableCell className="hidden sm:table-cell"><div className="h-4 w-24 bg-muted/50 animate-pulse rounded" /></TableCell>
                      <TableCell><div className="h-4 w-12 sm:w-16 bg-muted/50 animate-pulse rounded mx-auto sm:mx-0" /></TableCell>
                      <TableCell className="hidden md:table-cell"><div className="h-4 w-32 bg-muted/50 animate-pulse rounded" /></TableCell>
                      <TableCell className="pr-4 sm:pr-6 text-right"><div className="h-6 w-20 sm:h-8 sm:w-24 bg-muted/50 animate-pulse rounded-full ml-auto" /></TableCell>
                    </TableRow>
                  ))
                ) : products?.results?.map((product: Product) => (
                  <TableRow key={product.id} className="group border-b border-border hover:bg-muted/50 transition-colors">
                    <TableCell className="pl-4 sm:pl-6 py-3 sm:py-4">
                      <div className="font-semibold text-foreground text-xs sm:text-sm">{product.name}</div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell py-4">
                      <span className="text-xs font-mono text-muted-foreground">{product.sku}</span>
                    </TableCell>
                    <TableCell className="py-4 text-center sm:text-left">
                      <span className="font-bold text-foreground text-xs sm:text-sm">{product.current_stock}</span>
                    </TableCell>
                    <TableCell className="hidden md:table-cell py-4">
                      <span className="text-xs text-foreground">{product.stock_analysis?.analysis}</span>
                    </TableCell>
                    <TableCell className="pr-4 sm:pr-6 py-3 sm:py-4 text-right">
                      {product.current_stock > product.reorder_level ? (
                        <Badge className="bg-success/10 text-success border-success/20 font-bold gap-1 text-[10px] px-2 py-0">
                          <CheckCircle2 className="h-3 w-3" /> <span className="hidden sm:inline">En stock</span>
                        </Badge>
                      ) : product.current_stock > 0 ? (
                        <Badge className="bg-warning/10 text-warning border-warning/20 font-bold gap-1 text-[10px] px-2 py-0">
                          <AlertTriangle className="h-3 w-3" /> <span className="hidden sm:inline">Faible</span>
                        </Badge>
                      ) : (
                        <Badge className="bg-destructive/10 text-destructive border-destructive/20 font-bold gap-1 text-[10px] px-2 py-0">
                          <X className="h-3 w-3" /> <span className="hidden sm:inline">Rupture</span>
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
             </Table>
             
             {/* Pagination Stock */}
             {products?.count && products.count > 10 && (
               <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/50">
                 <div className="text-sm text-muted-foreground font-medium">
                   Affichage de {Math.min(products.count, (stockPage - 1) * 10 + 1)} à {Math.min(products.count, stockPage * 10)} sur {products.count} produits
                 </div>
                 <div className="flex items-center gap-2">
                   <Button
                     variant="outline"
                     size="icon"
                     disabled={stockPage === 1}
                     onClick={() => setStockPage(prev => prev - 1)}
                     className="h-9 w-9 border-border bg-muted/50 text-foreground hover:bg-muted disabled:opacity-30 transition-all rounded-lg"
                   >
                     <ChevronLeft className="h-4 w-4" />
                   </Button>
                   <div className="flex items-center justify-center h-9 min-w-[36px] px-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/20">
                     {stockPage}
                   </div>
                   <Button
                     variant="outline"
                     size="icon"
                     disabled={!products?.next}
                     onClick={() => setStockPage(prev => prev + 1)}
                     className="h-9 w-9 border-border bg-muted/50 text-foreground hover:bg-muted disabled:opacity-30 transition-all rounded-lg"
                   >
                     <ChevronRight className="h-4 w-4" />
                   </Button>
                 </div>
               </div>
             )}
          </CardContent>
        </Card>
    </>
  );
}
