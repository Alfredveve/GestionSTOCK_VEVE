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
           <Card className="bg-linear-to-br from-gray-900 to-gray-800 border-white/5 shadow-xl">
              <CardContent className="p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-white/80">Stock Global</p>
                  <div className="text-3xl font-bold text-white mt-1">
                    {products?.results?.reduce((acc: number, p: Product) => acc + (p.current_stock || 0), 0) || 0}
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20">
                  <Box className="h-6 w-6 text-indigo-400" />
                </div>
              </CardContent>
            </Card>
            <Card className="bg-linear-to-br from-gray-900 to-gray-800 border-white/5 shadow-xl">
              <CardContent className="p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-white/80">Alertes Stock Faible</p>
                  <div className="text-3xl font-bold text-amber-500 mt-1">
                    {products?.results?.filter((p: Product) => p.current_stock <= p.reorder_level && p.current_stock > 0).length || 0}
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-amber-500/10 flex items-center justify-center border border-amber-500/20">
                  <AlertTriangle className="h-6 w-6 text-amber-500" />
                </div>
              </CardContent>
            </Card>
            <Card className="bg-linear-to-br from-gray-900 to-gray-800 border-white/5 shadow-xl">
              <CardContent className="p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-white/80">Ruptures de Stock</p>
                  <div className="text-3xl font-bold text-rose-500 mt-1">
                    {products?.results?.filter((p: Product) => p.current_stock === 0).length || 0}
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-rose-500/10 flex items-center justify-center border border-rose-500/20">
                  <X className="h-6 w-6 text-rose-500" />
                </div>
              </CardContent>
            </Card>
        </div>

        <Card className="border-white/10 bg-linear-to-b from-gray-900/90 to-black/90 backdrop-blur-2xl shadow-2xl overflow-hidden">
          <CardContent className="p-0">
             <Table>
              <TableHeader className="bg-white/5 border-b border-white/5">
                <TableRow className="hover:bg-transparent border-none">
                  <TableHead className="py-4 pl-4 sm:pl-6 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-white">Produit</TableHead>
                  <TableHead className="hidden sm:table-cell py-4 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-white">SKU</TableHead>
                  <TableHead className="py-4 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-white text-center sm:text-left">Stock</TableHead>
                  <TableHead className="hidden md:table-cell py-4 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-white">Analyse</TableHead>
                  <TableHead className="py-4 pr-4 sm:pr-6 text-right text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-white">Statut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoadingProducts ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i} className="border-white/5">
                      <TableCell className="pl-4 sm:pl-6"><div className="h-4 w-32 sm:w-48 bg-white/5 animate-pulse rounded" /></TableCell>
                      <TableCell className="hidden sm:table-cell"><div className="h-4 w-24 bg-white/5 animate-pulse rounded" /></TableCell>
                      <TableCell><div className="h-4 w-12 sm:w-16 bg-white/5 animate-pulse rounded mx-auto sm:mx-0" /></TableCell>
                      <TableCell className="hidden md:table-cell"><div className="h-4 w-32 bg-white/5 animate-pulse rounded" /></TableCell>
                      <TableCell className="pr-4 sm:pr-6 text-right"><div className="h-6 w-20 sm:h-8 sm:w-24 bg-white/5 animate-pulse rounded-full ml-auto" /></TableCell>
                    </TableRow>
                  ))
                ) : products?.results?.map((product: Product) => (
                  <TableRow key={product.id} className="group border-b border-white/5 hover:bg-white/2 transition-colors">
                    <TableCell className="pl-4 sm:pl-6 py-3 sm:py-4">
                      <div className="font-semibold text-white text-xs sm:text-sm">{product.name}</div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell py-4">
                      <span className="text-xs font-mono text-white/50">{product.sku}</span>
                    </TableCell>
                    <TableCell className="py-4 text-center sm:text-left">
                      <span className="font-bold text-white text-xs sm:text-sm">{product.current_stock}</span>
                    </TableCell>
                    <TableCell className="hidden md:table-cell py-4">
                      <span className="text-xs text-white/70">{product.stock_analysis?.analysis}</span>
                    </TableCell>
                    <TableCell className="pr-4 sm:pr-6 py-3 sm:py-4 text-right">
                      {product.current_stock > product.reorder_level ? (
                        <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 font-bold gap-1 text-[10px] px-2 py-0">
                          <CheckCircle2 className="h-3 w-3" /> <span className="hidden sm:inline">En stock</span>
                        </Badge>
                      ) : product.current_stock > 0 ? (
                        <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20 font-bold gap-1 text-[10px] px-2 py-0">
                          <AlertTriangle className="h-3 w-3" /> <span className="hidden sm:inline">Faible</span>
                        </Badge>
                      ) : (
                        <Badge className="bg-rose-500/10 text-rose-500 border-rose-500/20 font-bold gap-1 text-[10px] px-2 py-0">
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
               <div className="flex items-center justify-between px-6 py-4 border-t border-white/5 bg-white/2">
                 <div className="text-sm text-white/50 font-medium">
                   Affichage de {Math.min(products.count, (stockPage - 1) * 10 + 1)} à {Math.min(products.count, stockPage * 10)} sur {products.count} produits
                 </div>
                 <div className="flex items-center gap-2">
                   <Button
                     variant="outline"
                     size="icon"
                     disabled={stockPage === 1}
                     onClick={() => setStockPage(prev => prev - 1)}
                     className="h-9 w-9 border-white/10 bg-white/5 text-white hover:bg-white/10 disabled:opacity-30 transition-all rounded-lg"
                   >
                     <ChevronLeft className="h-4 w-4" />
                   </Button>
                   <div className="flex items-center justify-center h-9 min-w-[36px] px-2 rounded-lg bg-indigo-600 text-white text-sm font-bold shadow-lg shadow-indigo-500/20">
                     {stockPage}
                   </div>
                   <Button
                     variant="outline"
                     size="icon"
                     disabled={!products?.next}
                     onClick={() => setStockPage(prev => prev + 1)}
                     className="h-9 w-9 border-white/10 bg-white/5 text-white hover:bg-white/10 disabled:opacity-30 transition-all rounded-lg"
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
