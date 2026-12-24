import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { 
  Plus, 
  Search, 
  Eye, 
  Edit, 
  Trash2, 
  FileSpreadsheet, 
  FileText, 
  Download, 
  LayoutGrid, 
  Box,
  Package,
  Loader2,
  MapPin,
  Monitor
} from 'lucide-react';
import inventoryService from '@/services/inventoryService';
import type { Product, Category } from '@/types';
import { cn } from '@/lib/utils';
import { ProductDetailsDrawer } from '@/components/inventory/ProductDetailsDrawer';
import { ProductForm } from '@/components/inventory/ProductForm';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useRef } from 'react';

// UI Components
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";

export function ListglobalProduits() {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [isExporting, setIsExporting] = useState<'excel' | 'pdf' | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [productForDetails, setProductForDetails] = useState<Product | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const handleOpenDetails = (product: Product) => {
    setSelectedProduct(product);
    setIsDrawerOpen(true);
  };

  const handleOpenStockBreakdown = (product: Product) => {
    setProductForDetails(product);
    setIsDetailsOpen(true);
  };

  const handleEdit = (product: Product) => {
    setSelectedProduct(product);
    setIsFormOpen(true);
  };

  const { data: products, isLoading } = useQuery({
    queryKey: ['products', searchTerm, categoryFilter, statusFilter, page],
    queryFn: () => inventoryService.getProducts({ 
      search: searchTerm, 
      category: categoryFilter || undefined,
      page,
      page_size: 12
    }),
  });

  const { data: stockBreakdown, isLoading: isLoadingBreakdown } = useQuery({
    queryKey: ['inventory-by-product', productForDetails?.id],
    queryFn: () => inventoryService.getInventoryByPOS({ product: productForDetails?.id }),
    enabled: !!productForDetails,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => inventoryService.deleteProduct(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setIsDeleting(false);
      setProductToDelete(null);
    }
  });

  const handleDelete = (product: Product) => {
    setProductToDelete(product);
    setIsDeleting(true);
  };

  const confirmDelete = () => {
    if (productToDelete) {
      deleteMutation.mutate(productToDelete.id);
    }
  };

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => inventoryService.getCategories(),
  });



  const handleExportExcel = async () => {
    try {
      setIsExporting('excel');
      await inventoryService.exportProductsExcel();
      toast.success("Inventaire exporté avec succès vers Excel");
    } catch (error) {
      console.error(error);
      toast.error("Erreur lors de l'exportation Excel");
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportPdf = async () => {
    try {
      setIsExporting('pdf');
      await inventoryService.exportProductsPdf();
      toast.success("Inventaire exporté avec succès vers PDF");
    } catch (error) {
      console.error(error);
      toast.error("Erreur lors de l'exportation PDF");
    } finally {
      setIsExporting(null);
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setIsImporting(true);
      const result = await inventoryService.importProducts(file);
      const total = result.created + result.updated;
      toast.success(`${total} produits traités (${result.created} créés, ${result.updated} mis à jour)`);
      queryClient.invalidateQueries({ queryKey: ['products'] });
    } catch (error) {
      console.error(error);
      toast.error("Erreur lors de l'importation des produits");
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-card p-4 sm:p-8">
      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-6 mb-8">
        <div>
          <div className="flex items-center gap-3">
             <div className="bg-primary p-1.5 rounded-lg shadow-lg shadow-primary/20 shrink-0">
               <Box className="h-5 w-5 sm:h-6 sm:w-6 text-foreground" />
             </div>
             <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-foreground uppercase leading-tight">Liste Globale Produits</h2>
          </div>
          <p className="text-muted-foreground mt-2 text-xs sm:text-sm font-medium">Consultez la disponibilité mondiale de vos produits</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            className="hidden" 
            accept=".xlsx, .xls"
            title="Importer des produits"
            aria-label="Importer des produits"
          />
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button 
              variant="outline" 
              onClick={handleExportExcel}
              disabled={isExporting !== null}
              className="flex-1 sm:flex-none bg-card border-none text-muted-foreground hover:bg-card hover:text-foreground transition-all disabled:opacity-50 h-11 sm:h-12 rounded-xl text-xs sm:text-sm"
            >
              {isExporting === 'excel' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
              Excel
            </Button>
            <Button 
              variant="outline" 
              onClick={handleExportPdf}
              disabled={isExporting !== null}
              className="flex-1 sm:flex-none bg-card border-none text-muted-foreground hover:bg-card hover:text-foreground transition-all disabled:opacity-50 h-11 sm:h-12 rounded-xl text-xs sm:text-sm"
            >
              {isExporting === 'pdf' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
              PDF
            </Button>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button 
              variant="outline" 
              onClick={handleImportClick}
              disabled={isImporting}
              className="flex-1 sm:flex-none bg-card border-none text-muted-foreground hover:bg-card hover:text-foreground transition-all disabled:opacity-50 h-11 sm:h-12 rounded-xl text-xs sm:text-sm"
            >
              {isImporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4 rotate-180" />}
              Importer
            </Button>
            <Button onClick={() => setIsFormOpen(true)} className="flex-1 sm:flex-none bg-primary hover:bg-primary text-primary-foreground shadow-xl shadow-primary/20 font-bold px-4 sm:px-6 h-11 sm:h-12 rounded-xl text-xs sm:text-sm">
              <Plus className="mr-2 h-4 w-4 sm:h-5 sm:w-5" />
              Nouveau
            </Button>
          </div>
        </div>
      </div>

      <Card className="border-none shadow-2xl bg-card rounded-4xl overflow-hidden">
        <div className="bg-linear-to-br from-[#1a1c23] via-[#23262f] to-[#1a1c23] p-8 text-foreground relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-primary/10 rounded-full blur-3xl -mr-32 -mt-32 pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-64 h-64 bg-primary/10 rounded-full blur-3xl -ml-20 -mb-20 pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
            <div>
              <h2 className="text-xl sm:text-3xl font-black tracking-tight mb-2 flex items-center gap-3 uppercase">
                <div className="bg-muted/50 p-2.5 rounded-xl backdrop-blur-sm border border-border shrink-0">
                   <Package className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
                </div>
                Stock Global
              </h2>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                <p className="text-muted-foreground font-medium sm:pl-14 uppercase tracking-wider text-[10px] sm:text-xs">Visibilité complète sur le réseau</p>
                <Badge className="bg-primary/10 text-primary border-primary/20 px-4 py-1.5 rounded-full font-black text-[10px] tracking-widest backdrop-blur-sm uppercase w-fit">
                   {products?.count || 0} ITEMS GLOBAUX
                </Badge>
              </div>
            </div>
            
            <div className="bg-muted/50 p-1.5 rounded-xl border border-border flex items-center gap-1 backdrop-blur-sm">
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => setViewMode('list')}
                className={cn(
                  "h-9 px-3 rounded-lg font-bold text-xs uppercase tracking-wider transition-all", 
                  viewMode === 'list' 
                    ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20" 
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                )}
              >
                <div className="flex items-center gap-2">
                  <LayoutGrid className="h-4 w-4" />
                  <span>Liste</span>
                </div>
              </Button>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => setViewMode('grid')}
                className={cn(
                  "h-9 px-3 rounded-lg font-bold text-xs uppercase tracking-wider transition-all", 
                  viewMode === 'grid' 
                    ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20" 
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                )}
              >
                <div className="flex items-center gap-2">
                  <LayoutGrid className="h-4 w-4" />
                  <span>Grille</span>
                </div>
              </Button>
            </div>
          </div>

          <div className="relative z-10 flex flex-col sm:flex-row items-center gap-4 bg-muted/50 p-4 rounded-2xl border border-border backdrop-blur-sm">
            <div className="relative w-full sm:flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Rechercher par nom, SKU..." 
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                className="pl-11 bg-foreground/50 border-none text-background placeholder:text-muted-foreground h-12 rounded-xl focus-visible:ring-2 focus-visible:ring-primary/50 transition-all hover:bg-foreground/70"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
              <select 
                title="Catégorie"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="h-12 w-full sm:w-48 rounded-xl border-none bg-foreground/50 px-4 text-sm font-bold outline-none text-muted-foreground focus:ring-2 focus:ring-primary/50 transition-all hover:bg-foreground/70"
              >
                <option value="" className="bg-foreground">Toutes catégories</option>
                {categories?.results?.map((category: Category) => (
                  <option key={category.id} value={category.id} className="bg-foreground">{category.name}</option>
                ))}
              </select>

              <select 
                title="Statut"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="h-12 w-full sm:w-40 rounded-xl border-none bg-foreground/50 px-4 text-sm font-bold outline-none text-muted-foreground focus:ring-2 focus:ring-primary/50 transition-all hover:bg-foreground/70"
              >
                <option value="" className="bg-foreground">Tous statuts</option>
                <option value="in_stock" className="bg-foreground">En Stock</option>
                <option value="low_stock" className="bg-foreground">Stock Faible</option>
                <option value="out_of_stock" className="bg-foreground">Rupture</option>
              </select>
            </div>
          </div>
        </div>

        <CardContent className="p-0">
          {viewMode === 'list' ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-card/50">
                  <TableRow className="border-border/5 hover:bg-transparent">
                    <TableHead className="w-[60px] pl-4 sm:pl-8 py-5 text-muted-foreground font-bold text-[10px] uppercase tracking-wider">#</TableHead>
                    <TableHead className="min-w-[150px] sm:min-w-[250px] text-muted-foreground font-bold text-[10px] uppercase tracking-wider">PRODUIT</TableHead>
                    <TableHead className="text-muted-foreground font-bold text-[10px] uppercase tracking-wider">STOCK</TableHead>
                    <TableHead className="hidden lg:table-cell text-muted-foreground font-bold text-[10px] uppercase tracking-wider">CATÉGORIE</TableHead>
                    <TableHead className="hidden md:table-cell text-muted-foreground font-bold text-[10px] uppercase tracking-wider text-center">DÉTAILS</TableHead>
                    <TableHead className="hidden sm:table-cell text-muted-foreground font-bold text-[10px] uppercase tracking-wider text-center">STATUT</TableHead>
                    <TableHead className="text-muted-foreground pr-4 sm:pr-8 font-bold text-[10px] uppercase tracking-wider text-center">ACTES</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <TableRow key={i} className="border-border/5">
                        <TableCell className="pl-8 py-5"><div className="h-4 w-4 bg-foreground animate-pulse rounded" /></TableCell>
                        <TableCell><div className="h-4 w-32 bg-foreground animate-pulse rounded" /></TableCell>
                        <TableCell><div className="h-6 w-20 bg-foreground animate-pulse rounded-lg" /></TableCell>
                        <TableCell><div className="h-6 w-20 bg-foreground animate-pulse rounded-lg" /></TableCell>
                        <TableCell><div className="h-8 w-24 bg-foreground animate-pulse rounded-xl" /></TableCell>
                        <TableCell><div className="h-6 w-16 bg-foreground animate-pulse rounded-lg" /></TableCell>
                        <TableCell className="pr-8"><div className="flex justify-center gap-2"><div className="h-8 w-8 bg-foreground animate-pulse rounded-lg" /></div></TableCell>
                      </TableRow>
                    ))
                  ) : products?.results?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-64 text-center">
                        <div className="flex flex-col items-center gap-3">
                          <Box className="h-12 w-12 text-foreground" />
                          <span className="text-muted-foreground font-medium italic">Aucun produit trouvé.</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    products?.results?.map((product: Product, index: number) => (
                      <TableRow key={product.id} className="group hover:bg-muted/50 transition-all border-border">
                        <TableCell className="pl-4 sm:pl-8 font-bold text-muted-foreground">{(page - 1) * 12 + index + 1}</TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <div className="font-bold text-foreground text-base uppercase group-hover:text-primary transition-colors">{product.name}</div>
                            {product.sku && <div className="text-[10px] font-mono text-muted-foreground tracking-wider">#{product.sku}</div>}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="bg-primary/10 text-primary border-none font-black text-[10px] sm:text-[11px] px-3 py-1 rounded-lg">
                            {product.current_stock}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          <Badge variant="secondary" className="bg-foreground text-muted-foreground font-bold uppercase text-[9px] px-2.5 py-1">
                            {product.category_name}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-center">
                           <Button 
                             variant="ghost" 
                             size="sm"
                             onClick={() => handleOpenStockBreakdown(product)}
                             className="bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 font-black text-[10px] px-3 py-1 rounded-xl transition-all"
                           >
                              <MapPin className="h-3 w-3 mr-1.5" />
                              DÉTAILS MAGASINS
                           </Button>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell text-center">
                          {product.current_stock > product.reorder_level ? (
                            <Badge className="bg-success/20 text-success border-none font-bold px-3 py-1 rounded-xl text-[10px] uppercase">
                              En Stock
                            </Badge>
                          ) : product.current_stock > 0 ? (
                            <Badge className="bg-warning/20 text-warning border-none font-bold px-3 py-1 rounded-xl text-[10px] uppercase">
                              Stock Faible
                            </Badge>
                          ) : (
                            <Badge className="bg-destructive/20 text-destructive border-none font-bold px-3 py-1 rounded-xl text-[10px] uppercase">
                              Rupture
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="pr-4 sm:pr-8">
                          <div className="flex items-center justify-center gap-2">
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              onClick={() => handleOpenDetails(product)}
                              className="h-9 w-9 text-muted-foreground hover:text-primary hover:bg-muted/50 rounded-xl"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              onClick={() => handleEdit(product)}
                              className="h-9 w-9 text-muted-foreground hover:text-warning hover:bg-muted/50 rounded-xl"
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              onClick={() => handleDelete(product)}
                              className="h-9 w-9 text-muted-foreground hover:text-destructive hover:bg-muted/50 rounded-xl"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="p-4 sm:p-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
                {isLoading ? (
                  Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="h-[220px] rounded-3xl bg-muted/50 animate-pulse border border-border" />
                  ))
                ) : products?.results?.length === 0 ? (
                  <div className="col-span-full h-64 flex items-center justify-center text-muted-foreground italic">
                    Aucun produit trouvé.
                  </div>
                ) : (
                  products?.results?.map((product: Product) => (
                    <div key={product.id} className="group relative bg-card/30 rounded-4xl border border-border p-6 hover:border-primary/30 transition-all duration-300 flex flex-col">
                      <div className="flex justify-between items-start mb-4">
                        <Badge className="bg-primary/10 text-primary border-none text-[9px] px-2 py-1 rounded-lg">
                          {product.category_name}
                        </Badge>
                        <span className="text-[10px] font-mono text-muted-foreground font-black">#{product.sku}</span>
                      </div>

                      <h3 className="text-foreground font-black text-lg uppercase leading-tight mb-2 group-hover:text-primary transition-colors line-clamp-2 min-h-12">
                        {product.name}
                      </h3>

                      <div className="bg-card p-4 rounded-2xl border border-border mb-6 group-hover:border-primary/20 transition-all">
                        <p className="text-[10px] text-muted-foreground font-black uppercase mb-1 tracking-widest">Stock Global</p>
                        <div className="flex items-baseline gap-2">
                          <p className="text-3xl font-black text-foreground">{product.current_stock}</p>
                          <p className="text-xs font-bold text-muted-foreground">unités</p>
                        </div>
                      </div>

                      <div className="mt-auto flex items-center justify-between gap-2">
                         <Button 
                           onClick={() => handleOpenStockBreakdown(product)}
                           className="flex-1 h-11 bg-primary hover:bg-primary text-primary-foreground font-black text-[10px] uppercase rounded-xl transition-all shadow-lg shadow-primary/10"
                         >
                            <MapPin className="h-3.5 w-3.5 mr-2" />
                            Répartition
                         </Button>
                         <Button 
                           variant="ghost" 
                           size="icon"
                           onClick={() => handleOpenDetails(product)}
                           className="h-11 w-11 bg-muted/50 text-muted-foreground hover:text-foreground rounded-xl"
                         >
                            <Eye className="h-4 w-4" />
                         </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </CardContent>

        <div className="p-8 bg-card/30 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs font-black uppercase tracking-widest text-muted-foreground">
            Affichage <span className="text-foreground">{products?.results?.length || 0}</span> sur <span className="text-foreground">{products?.count || 0}</span> PRODUITS
          </div>
          <div className="flex items-center gap-3">
            <Button 
              variant="outline" 
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={!products?.previous || isLoading}
              className="bg-card border-none text-foreground font-bold h-11 px-6 rounded-xl hover:bg-primary disabled:opacity-50 transition-all"
            >
              Précédent
            </Button>
            <div className="h-11 w-11 flex items-center justify-center font-black bg-primary text-primary-foreground rounded-xl shadow-lg shadow-primary/20">
               {page}
            </div>
            <Button 
              variant="outline" 
              onClick={() => setPage(p => p + 1)}
              disabled={!products?.next || isLoading}
              className="bg-card border-none text-foreground font-bold h-11 px-6 rounded-xl hover:bg-primary disabled:opacity-50 transition-all"
            >
              Suivant
            </Button>
          </div>
        </div>
      </Card>

      {/* Stock Breakdown Dialog */}
      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="max-w-2xl bg-card border border-border rounded-4xl p-0 overflow-hidden outline-none">
          <DialogHeader className="p-8 bg-linear-to-br from-[#1a1c23] to-[#23262f] text-foreground">
            <div className="flex items-center gap-4">
               <div className="h-12 w-12 rounded-2xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
                  <Monitor className="h-6 w-6" />
               </div>
               <div>
                  <DialogTitle className="text-2xl font-black uppercase tracking-tight">{productForDetails?.name}</DialogTitle>
                  <p className="text-muted-foreground font-medium text-xs uppercase tracking-wider mt-1">Répartition du stock par point de vente</p>
               </div>
            </div>
          </DialogHeader>

          <div className="p-8">
             {isLoadingBreakdown ? (
               <div className="h-64 flex flex-col items-center justify-center gap-4">
                  <Loader2 className="h-10 w-10 text-primary animate-spin" />
                  <p className="text-muted-foreground font-bold uppercase tracking-widest text-[10px]">Chargement des données...</p>
               </div>
             ) : stockBreakdown?.results?.length === 0 ? (
               <div className="h-64 flex flex-col items-center justify-center gap-4">
                  <p className="text-muted-foreground font-medium">Aucun stock répertorié pour ce produit.</p>
               </div>
             ) : (
               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {stockBreakdown?.results?.map((item: { id: number; pos_name: string; quantity: number }) => (
                    <div key={item.id} className="bg-muted/50 border border-border p-5 rounded-3xl group hover:border-primary/30 transition-all">
                       <div className="flex items-center gap-3 mb-3">
                          <MapPin className="h-4 w-4 text-primary" />
                          <span className="font-black text-foreground uppercase text-sm">{item.pos_name}</span>
                       </div>
                       <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Disponible</span>
                          <Badge className="bg-muted/50 text-foreground border-none font-black text-lg px-4 py-1.5 rounded-2xl">
                             {item.quantity}
                          </Badge>
                       </div>
                       <div className="mt-4 h-1.5 bg-muted/50 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-primary rounded-full transition-all duration-500" 
                            style={{ width: `${Math.min((item.quantity / (productForDetails?.current_stock || 1)) * 100, 100)}%` } as React.CSSProperties}
                          />
                       </div>
                    </div>
                  ))}
               </div>
             )}
          </div>
          
          <div className="p-6 bg-muted/50 flex justify-end">
             <Button 
               onClick={() => setIsDetailsOpen(false)}
               className="h-12 px-8 rounded-2xl bg-foreground hover:bg-foreground/80 text-background font-black text-xs uppercase"
             >
                Fermer
             </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ProductForm 
        isOpen={isFormOpen} 
        onClose={() => {
          setIsFormOpen(false);
          setSelectedProduct(null);
        }} 
        product={selectedProduct || undefined}
      />

      <ProductDetailsDrawer 
        product={selectedProduct} 
        isOpen={isDrawerOpen} 
        onClose={() => {
          setIsDrawerOpen(false);
          setSelectedProduct(null);
        }}
        onStartSale={(product) => {
          navigate('/pos', { state: { selectedProduct: product } });
          setIsDrawerOpen(false);
        }}
        onEdit={(product) => {
          setIsDrawerOpen(false);
          setSelectedProduct(product);
          setIsFormOpen(true);
        }}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleting} onOpenChange={setIsDeleting}>
        <DialogContent className="max-w-md bg-card border border-border rounded-4xl p-8 overflow-hidden outline-none">
          <div className="flex flex-col items-center text-center space-y-6">
            <div className="h-20 w-20 rounded-3xl bg-destructive/10 flex items-center justify-center">
              <Trash2 className="h-10 w-10 text-destructive" />
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-black text-foreground uppercase tracking-tight">Supprimer le produit ?</h3>
              <p className="text-muted-foreground font-medium">
                Êtes-vous sûr de vouloir supprimer <span className="font-bold text-foreground uppercase">"{productToDelete?.name}"</span> ? Cette action est irréversible.
              </p>
            </div>
            <div className="flex items-center gap-3 w-full">
              <Button 
                variant="ghost" 
                onClick={() => setIsDeleting(false)}
                className="flex-1 h-14 rounded-2xl font-bold text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all"
              >
                Annuler
              </Button>
              <Button 
                onClick={confirmDelete}
                disabled={deleteMutation.isPending}
                className="flex-1 h-14 rounded-2xl bg-destructive hover:bg-destructive text-destructive-foreground font-black shadow-lg shadow-destructive/20 transition-all"
              >
                {deleteMutation.isPending ? "Suppression..." : "DÉTRUIRE"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
