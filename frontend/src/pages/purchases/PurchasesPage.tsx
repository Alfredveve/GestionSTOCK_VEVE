import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import inventoryService from '@/services/inventoryService';
import purchasesService from '@/services/purchasesService';
import salesService from '@/services/salesService';
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { 
  Truck, 
  Search, 
  CheckCircle2, 
  Clock, 
  Plus,
  TrendingUp,
  Package,
  Eye,
  Edit,
  Printer,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Calendar,
  FileSpreadsheet,
  FileText,
  Loader2
} from 'lucide-react';
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from "framer-motion";
import type { Receipt, ReceiptCreatePayload } from '@/types';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { formatCurrency } from '@/lib/formatters';
import { getApiErrorMessage, getErrorText } from '@/lib/utils';


export function PurchasesPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'received'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingReceiptId, setEditingReceiptId] = useState<number | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [receiptToDelete, setReceiptToDelete] = useState<Receipt | null>(null);
  const queryClient = useQueryClient();

  // Form State
  const [selectedSupplier, setSelectedSupplier] = useState<string>('');
  const [selectedPOS, setSelectedPOS] = useState<string>('');
  const [receiptDate, setReceiptDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [reference, setReference] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [items, setItems] = useState<{ productId: string; quantity: number; unitCost: number }[]>([]);

  const { data: receipts, isLoading, refetch } = useQuery({
    queryKey: ['receipts', page, searchQuery, statusFilter],
    queryFn: () => purchasesService.getReceipts({ 
      page, 
      search: searchQuery || undefined,
      status: statusFilter === 'all' ? undefined : statusFilter
    }),
    placeholderData: (previousData) => previousData,
  });

  const { data: suppliers } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => purchasesService.getSuppliers(),
  });

  const { data: products } = useQuery({
    queryKey: ['products'],
    queryFn: () => inventoryService.getProducts({ page_size: 100 }),
  });

  const { data: pointsOfSale } = useQuery({
    queryKey: ['points-of-sale'],
    queryFn: () => salesService.getPointsOfSale(),
  });

  const createMutation = useMutation({
    mutationFn: (data: ReceiptCreatePayload) => purchasesService.createReceipt(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['receipts'] });
      toast.success('Le bon de réception a été créé avec succès.');
      setIsModalOpen(false);
      resetForm();
    },
    onError: (error: unknown) => {
      console.error(error);
      toast.error('Erreur lors de la création du bon : ' + (getApiErrorMessage(error) || getErrorText(error)));
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<ReceiptCreatePayload> }) => purchasesService.updateReceipt(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['receipts'] });
      toast.success('Le bon de réception a été mis à jour avec succès.');
      setIsModalOpen(false);
      resetForm();
    },
    onError: (error: unknown) => {
      console.error(error);
      toast.error('Erreur lors de la mise à jour du bon : ' + (getApiErrorMessage(error) || getErrorText(error)));
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => purchasesService.deleteReceipt(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['receipts'] });
      toast.success('Le bon de réception a été supprimé avec succès.');
      setIsDeleteModalOpen(false);
      setReceiptToDelete(null);
    },
    onError: (error: unknown) => {
      console.error(error);
      toast.error('Erreur lors de la suppression du bon : ' + (getApiErrorMessage(error) || getErrorText(error)));
    }
  });

  const resetForm = () => {
    setEditingReceiptId(null);
    setSelectedSupplier('');
    setSelectedPOS('');
    setReceiptDate(new Date().toISOString().split('T')[0]);
    setReference('');
    setNotes('');
    setItems([]);
  };

  const handleAddItem = () => {
    setItems([...items, { productId: '', quantity: 1, unitCost: 0 }]);
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleUpdateItem = (index: number, field: string, value: string | number) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  const handleEdit = async (receipt: Receipt) => {
    try {
      const fullReceipt = await purchasesService.getReceipt(receipt.id);
      setEditingReceiptId(receipt.id);
      setSelectedSupplier(fullReceipt.supplier.toString());
      setSelectedPOS(fullReceipt.point_of_sale?.toString() || '');
      setReceiptDate(fullReceipt.date_received);
      setReference(fullReceipt.supplier_reference || '');
      setNotes(fullReceipt.notes || '');
      
      if (fullReceipt.items) {
          setItems(fullReceipt.items.map(item => ({
            productId: item.product.toString(),
            quantity: item.quantity,
            unitCost: Number(item.unit_cost)
          })));
      } else {
          setItems([]);
      }
      
      setIsModalOpen(true);
    } catch {
      toast.error("Impossible de charger les détails du bon");
    }
  };

  const promptDelete = (receipt: Receipt) => {
    setReceiptToDelete(receipt);
    setIsDeleteModalOpen(true);
  };
   
  const handleDeleteConfirm = () => {
    if (receiptToDelete) {
      deleteMutation.mutate(receiptToDelete.id);
    }
  };

  const handleSubmit = () => {
    if (!selectedSupplier || !selectedPOS || items.length === 0) {
      toast.error('Veuillez remplir tous les champs obligatoires.');
      return;
    }

    const payload: ReceiptCreatePayload = {
      supplier: parseInt(selectedSupplier),
      point_of_sale: parseInt(selectedPOS),
      date_received: receiptDate,
      reference: reference,
      notes: notes,
      status: 'received',
      items: items.map(item => ({
        product: parseInt(item.productId),
        quantity: typeof item.quantity === 'string' ? parseInt(item.quantity) : item.quantity,
        unit_cost: typeof item.unitCost === 'string' ? parseFloat(item.unitCost) : item.unitCost,
        is_wholesale: true
      }))
    };

    if (editingReceiptId) {
      updateMutation.mutate({ id: editingReceiptId, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setPage(1);
  };

  const handleStatusFilterChange = (status: 'all' | 'pending' | 'received') => {
    setStatusFilter(status);
    setPage(1);
  };

  const totalAmount = receipts?.results?.reduce((acc: number, r: Receipt) => acc + Number(r.total_amount), 0) || 0;
  const pendingCount = receipts?.results?.filter((r: Receipt) => r.status === 'pending').length || 0;
  const receivedCount = receipts?.results?.filter((r: Receipt) => r.status === 'received').length || 0;

  const [isExporting, setIsExporting] = useState<'excel' | 'pdf' | null>(null);

  const handleExportExcel = async () => {
    try {
      setIsExporting('excel');
      await purchasesService.exportReceiptsExcel();
      toast.success("Registre des achats exporté (Excel)");
    } catch {
      toast.error("Erreur lors de l'exportation Excel");
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportPdf = async () => {
    try {
      setIsExporting('pdf');
      await purchasesService.exportReceiptsPdf();
      toast.success("Journal des achats exporté (PDF)");
    } catch {
      toast.error("Erreur lors de l'exportation PDF");
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <div className="min-h-screen bg-card text-foreground p-4 md:p-8 space-y-8 pb-20 rounded-2xl border border-border shadow-2xl">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="bg-linear-to-br from-primary to-primary p-2.5 rounded-xl shadow-lg shadow-primary/20 text-primary-foreground">
              <Truck className="h-6 w-6" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">Achats & Réceptions</h1>
          </div>
          <p className="text-muted-foreground ml-1">
            Gérez vos commandes fournisseurs et suivez les réceptions de marchandises en temps réel.
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <Button 
            variant="outline" 
            size="sm" 
            className="h-10 bg-muted/50 border-border text-foreground hover:bg-muted" 
            onClick={() => refetch()}
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Actualiser
          </Button>

          <div className="flex items-center gap-2 border-l border-border/10 pl-3">
            <Button 
              variant="outline" 
              size="sm"
              onClick={handleExportExcel}
              disabled={isExporting !== null}
              className="h-10 bg-muted/50 border-border text-muted-foreground hover:text-foreground"
            >
              {isExporting === 'excel' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
            </Button>
            <Button 
              variant="outline" 
              size="sm"
              onClick={handleExportPdf}
              disabled={isExporting !== null}
              className="h-10 bg-muted/50 border-border text-muted-foreground hover:text-foreground"
            >
              {isExporting === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            </Button>
          </div>

          <Button className="h-10 bg-linear-to-r from-primary to-primary hover:from-primary hover:to-primary text-primary-foreground shadow-lg shadow-primary/20 font-bold px-6" onClick={() => setIsModalOpen(true)}>
            <Plus className="mr-2 h-5 w-5" />
            Nouveau Bon
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="bg-linear-to-br from-card to-muted border-border/5 shadow-xl">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total Achats (Mois)</p>
                <div className="text-3xl font-bold text-foreground mt-1">{formatCurrency(totalAmount)}</div>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20">
                <TrendingUp className="h-6 w-6 text-primary" />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Card className="bg-linear-to-br from-card to-muted border-border/5 shadow-xl">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">En Attente</p>
                <div className="text-3xl font-bold text-warning mt-1">{pendingCount} Bons</div>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-warning/10 flex items-center justify-center border border-warning/20">
                <Clock className="h-6 w-6 text-warning" />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <Card className="bg-linear-to-br from-card to-muted border-border/5 shadow-xl">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Commandes Reçues</p>
                <div className="text-3xl font-bold text-success mt-1">{receivedCount} Bons</div>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-success/10 flex items-center justify-center border border-success/20">
                <CheckCircle2 className="h-6 w-6 text-success" />
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-muted/50 p-4 rounded-2xl border border-border backdrop-blur-sm">
        <div className="flex items-center gap-2 bg-background/50 p-1 rounded-xl border border-border self-start sm:self-center">
            <button 
              onClick={() => handleStatusFilterChange('all')}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap",
                statusFilter === 'all' ? "bg-muted text-foreground shadow-lg" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Tous les bons
            </button>
            <button 
              onClick={() => handleStatusFilterChange('pending')}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2",
                statusFilter === 'pending' ? "bg-warning text-warning-foreground shadow-lg shadow-warning/25" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Clock className="h-3 w-3" /> En attente
            </button>
            <button 
              onClick={() => handleStatusFilterChange('received')}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2",
                statusFilter === 'received' ? "bg-success text-success-foreground shadow-lg shadow-success/25" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <CheckCircle2 className="h-3 w-3" /> Reçus
            </button>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input 
            placeholder="Référence ou fournisseur..." 
            className="w-full flex h-11 pl-10 bg-background/50 border border-border text-foreground placeholder:text-muted-foreground rounded-xl focus:ring-2 focus:ring-primary/50 outline-none transition-all px-3 py-2 text-sm"
            value={searchQuery}
            onChange={handleSearchChange}
          />
        </div>
      </div>

      {/* Table Section */}
      <Card className="border-border/10 bg-linear-to-b from-gray-900/90 to-black/90 backdrop-blur-2xl shadow-2xl overflow-hidden rounded-2xl">
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/50 border-b border-border">
              <TableRow className="hover:bg-transparent border-none">
                <TableHead className="pl-6 py-5 text-[11px] font-bold uppercase tracking-widest text-foreground">N° Bon</TableHead>
                <TableHead className="py-5 text-[11px] font-bold uppercase tracking-widest text-foreground">Fournisseur</TableHead>
                <TableHead className="py-5 text-[11px] font-bold uppercase tracking-widest text-foreground">Statut</TableHead>
                <TableHead className="py-5 text-[11px] font-bold uppercase tracking-widest text-foreground">Date de réception</TableHead>
                <TableHead className="py-5 text-right text-[11px] font-bold uppercase tracking-widest text-foreground">Total HT</TableHead>
                <TableHead className="py-5 pr-6 text-right text-[11px] font-bold uppercase tracking-widest text-foreground">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i} className="border-border/5">
                    <TableCell className="pl-6"><div className="h-4 w-28 bg-muted/50 animate-pulse rounded" /></TableCell>
                    <TableCell><div className="h-4 w-40 bg-muted/50 animate-pulse rounded" /></TableCell>
                    <TableCell><div className="h-6 w-20 bg-muted/50 animate-pulse rounded-lg" /></TableCell>
                    <TableCell><div className="h-4 w-24 bg-muted/50 animate-pulse rounded" /></TableCell>
                    <TableCell className="text-right"><div className="h-4 w-24 bg-muted/50 animate-pulse rounded ml-auto" /></TableCell>
                    <TableCell className="pr-6 text-right"><div className="h-8 w-8 bg-muted/50 animate-pulse rounded ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : receipts?.results?.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-64 text-center border-none">
                    <div className="flex flex-col items-center justify-center text-muted-foreground">
                      <Package className="h-16 w-16 mb-4 stroke-1" />
                      <p className="text-xl font-bold text-foreground">Aucun bon trouvé</p>
                      <p className="text-sm">Essayez de modifier vos critères de recherche.</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                <AnimatePresence mode="popLayout">
                  {receipts?.results?.map((receipt: Receipt, index: number) => (
                    <motion.tr 
                      key={receipt.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="group border-b border-border hover:bg-muted/50 transition-colors"
                    >
                      <TableCell className="pl-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono bg-primary/10 text-primary border border-primary/20 font-bold uppercase">
                            {receipt.receipt_number}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="py-4 font-semibold text-foreground">
                        {receipt.supplier_name}
                      </TableCell>
                      <TableCell className="py-4">
                        <Badge className={`gap-1.5 pl-1.5 pr-2.5 py-1 text-[10px] uppercase tracking-wider font-bold border ${
                          receipt.status === 'received' ? 'bg-success/10 text-success border-success/20' :
                          'bg-warning/10 text-warning border-warning/20'
                        }`} variant="outline">
                          {receipt.status === 'received' ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                          {receipt.status === 'received' ? 'Reçu' : 'En attente'}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-4">
                        <div className="flex items-center gap-2 text-foreground text-sm">
                          <Calendar className="h-3.5 w-3.5 opacity-50" />
                          {new Date(receipt.date_received).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </div>
                      </TableCell>
                      <TableCell className="text-right py-4 font-mono font-bold text-sm text-foreground">
                        {formatCurrency(receipt.total_amount)}
                      </TableCell>
                      <TableCell className="pr-6 text-right py-4">
                        <div className="flex items-center justify-end gap-2">
                           <Button 
                             variant="ghost" 
                             size="icon" 
                             title="Voir les détails"
                             className="h-9 w-9 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-all scale-90 group-hover:scale-100"
                           >
                             <Eye className="h-4.5 w-4.5" />
                           </Button>
                           <Button 
                             variant="ghost" 
                             size="icon" 
                             title="Modifier"
                             onClick={() => handleEdit(receipt)}
                             disabled={receipt.status !== 'pending'}
                             className="h-9 w-9 rounded-lg hover:bg-primary/20 text-primary hover:text-primary transition-all scale-90 group-hover:scale-100 disabled:opacity-30 disabled:cursor-not-allowed"
                           >
                             <Edit className="h-4.5 w-4.5" />
                           </Button>
                           <Button 
                             variant="ghost" 
                             size="icon" 
                             title="Supprimer"
                             onClick={() => promptDelete(receipt)}
                             disabled={receipt.status !== 'pending'}
                             className="h-9 w-9 rounded-lg hover:bg-destructive/20 text-destructive hover:text-destructive transition-all scale-90 group-hover:scale-100 disabled:opacity-30 disabled:cursor-not-allowed"
                           >
                             <Trash2 className="h-4.5 w-4.5" />
                           </Button>
                           <Button 
                             variant="ghost" 
                             size="icon" 
                             title="Imprimer"
                             className="h-9 w-9 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-all scale-90 group-hover:scale-100"
                           >
                             <Printer className="h-4.5 w-4.5" />
                           </Button>
                        </div>
                      </TableCell>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              )}
            </TableBody>
          </Table>

          {/* Pagination Section */}
          {receipts?.count && receipts.count > 10 && (
            <div className="flex items-center justify-between px-6 py-5 border-t border-border bg-muted/50">
              <div className="text-sm text-muted-foreground font-medium">
                Affichage de <span className="text-foreground">{Math.min(receipts.count, (page - 1) * 10 + 1)}</span> à <span className="text-foreground">{Math.min(receipts.count, page * 10)}</span> sur <span className="text-foreground">{receipts.count}</span> résultats
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  disabled={page === 1}
                  onClick={() => setPage(prev => prev - 1)}
                  className="h-10 w-10 border-border bg-muted/50 text-foreground hover:bg-muted disabled:opacity-20 transition-all rounded-xl"
                >
                  <ChevronLeft className="h-4.5 w-4.5" />
                </Button>
                <div className="flex items-center justify-center h-10 min-w-[40px] px-3 rounded-xl bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/20">
                  {page}
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  disabled={!receipts?.next}
                  onClick={() => setPage(prev => prev + 1)}
                  className="h-10 w-10 border-border bg-muted/50 text-foreground hover:bg-muted disabled:opacity-20 transition-all rounded-xl"
                >
                  <ChevronRight className="h-4.5 w-4.5" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* NEW RECEIPT MODAL */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto bg-foreground border-border/10 text-background p-0 rounded-2xl">
          <DialogHeader className="p-6 border-b border-border bg-muted/50">
            <DialogTitle className="text-2xl font-bold flex items-center gap-3">
              <div className="bg-primary/10 p-2 rounded-lg">
                <Plus className="h-5 w-5 text-primary" />
              </div>
              {editingReceiptId ? 'Modifier le Bon de Réception' : 'Nouveau Bon de Réception'}
            </DialogTitle>
          </DialogHeader>

          <div className="p-6 space-y-6">
            {/* General Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-muted-foreground">Fournisseur <span className="text-destructive">*</span></Label>
                <Select value={selectedSupplier} onValueChange={setSelectedSupplier}>
                  <SelectTrigger className="bg-muted/50 border-border text-foreground h-11">
                    <SelectValue placeholder="Choisir un fournisseur" />
                  </SelectTrigger>
                  <SelectContent className="bg-foreground border-border/10 text-background">
                    {suppliers?.results?.map((s) => (
                      <SelectItem key={s.id} value={s.id.toString()}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-muted-foreground">Point de Vente (Réception) <span className="text-destructive">*</span></Label>
                <Select value={selectedPOS} onValueChange={setSelectedPOS}>
                  <SelectTrigger className="bg-muted/50 border-border text-foreground h-11">
                    <SelectValue placeholder="Choisir un magasin" />
                  </SelectTrigger>
                  <SelectContent className="bg-foreground border-border/10 text-background">
                    {pointsOfSale?.results?.map((pos) => (
                      <SelectItem key={pos.id} value={pos.id.toString()}>{pos.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-muted-foreground">Date de Réception</Label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="date"
                    id="receiptDate"
                    value={receiptDate}
                    aria-label="Date de réception"
                    onChange={(e) => setReceiptDate(e.target.value)}
                    className="w-full pl-10 h-11 bg-muted/50 border border-border text-foreground rounded-md focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-muted-foreground">Référence Externe</Label>
                <input
                  type="text"
                  placeholder="N° BL fournisseur..."
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="w-full px-3 h-11 bg-muted/50 border border-border text-foreground rounded-md focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            {/* Items Table */}
            <div className="space-y-4 pt-4 border-t border-border/5">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <Package className="h-5 w-5 text-primary" />
                  Articles reçus
                </h3>
                <Button 
                  onClick={handleAddItem}
                  type="button" 
                  variant="outline" 
                  size="sm" 
                  className="bg-primary/10 border-primary/20 text-primary hover:bg-primary/20"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Ajouter un produit
                </Button>
              </div>

              <div className="overflow-hidden border border-border/5 rounded-xl">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow className="border-border/5 hover:bg-transparent">
                      <TableHead className="text-muted-foreground">Produit</TableHead>
                      <TableHead className="text-muted-foreground w-32 text-center">Quantité</TableHead>
                      <TableHead className="text-muted-foreground w-44 text-right">Coût Unitaire (HT)</TableHead>
                      <TableHead className="text-muted-foreground w-44 text-right">Total HT</TableHead>
                      <TableHead className="w-12"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.length === 0 ? (
                      <TableRow className="border-none">
                        <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                          Aucun produit ajouté. Cliquez sur "Ajouter un produit".
                        </TableCell>
                      </TableRow>
                    ) : (
                      items.map((item, index) => (
                        <TableRow key={index} className="border-border hover:bg-muted/50 group">
                          <TableCell className="py-3">
                            <Select 
                              value={item.productId} 
                              onValueChange={(val) => handleUpdateItem(index, 'productId', val)}
                            >
                              <SelectTrigger className="bg-transparent border-border/10 h-10">
                                <SelectValue placeholder="Rechercher..." />
                              </SelectTrigger>
                              <SelectContent className="bg-foreground border-border/10 text-background">
                                {products?.results?.map((p) => (
                                  <SelectItem key={p.id} value={p.id.toString()}>{p.name} ({p.sku})</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="py-3">
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              aria-label="Quantité"
                              placeholder="Qté"
                              onChange={(e) => handleUpdateItem(index, 'quantity', e.target.value)}
                              className="w-full h-10 bg-muted/50 border border-border text-foreground text-center rounded-md outline-none focus:ring-1 focus:ring-primary"
                            />
                          </TableCell>
                          <TableCell className="py-3">
                            <input
                              type="number"
                              step="0.01"
                              value={item.unitCost}
                              aria-label="Coût unitaire"
                              placeholder="P.U."
                              onChange={(e) => handleUpdateItem(index, 'unitCost', e.target.value)}
                              className="w-full h-10 bg-muted/50 border border-border text-foreground text-right pr-3 rounded-md outline-none focus:ring-1 focus:ring-primary"
                            />
                          </TableCell>
                          <TableCell className="py-3 text-right font-bold text-foreground pr-4">
                            {formatCurrency(item.quantity * item.unitCost)}
                          </TableCell>
                          <TableCell className="py-3 text-right">
                            <Button 
                              onClick={() => handleRemoveItem(index)}
                              variant="ghost" 
                              size="icon" 
                              className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            <div className="space-y-2 pt-4 border-t border-border/5">
                <Label className="text-muted-foreground">Notes / Commentaires</Label>
                <textarea
                  rows={3}
                  placeholder="Détails supplémentaires..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-3 bg-muted/50 border border-border text-foreground rounded-md focus:outline-none focus:ring-1 focus:ring-primary"
                />
            </div>
          </div>

          <DialogFooter className="p-6 border-t border-border bg-muted/50 gap-3">
            <Button 
              variant="outline" 
              onClick={() => setIsModalOpen(false)}
              className="bg-transparent border-border text-foreground hover:bg-muted/50"
            >
              Annuler
            </Button>
              <Button 
                onClick={handleSubmit}
                disabled={createMutation.isPending || updateMutation.isPending}
                className="bg-linear-to-r from-primary to-primary hover:from-primary hover:to-primary text-primary-foreground px-8 font-bold shadow-lg shadow-primary/20"
              >
                {createMutation.isPending || updateMutation.isPending ? (
                  <div className="flex items-center gap-2">
                    <div className="h-4 w-4 border-2 border-border/30 border-t-white rounded-full animate-spin" />
                    {editingReceiptId ? 'Mise à jour...' : 'Création...'}
                  </div>
                ) : (editingReceiptId ? 'Mettre à jour' : 'Valider la Réception')}
              </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={isDeleteModalOpen} onOpenChange={setIsDeleteModalOpen}>
        <DialogContent className="bg-foreground border-border/10 text-background p-0 rounded-2xl max-w-md">
          <DialogHeader className="p-6 border-b border-border bg-muted/50">
            <DialogTitle className="text-xl font-bold flex items-center gap-3">
              <div className="bg-destructive/10 p-2 rounded-lg">
                <Trash2 className="h-5 w-5 text-destructive" />
              </div>
              Confirmer la suppression
            </DialogTitle>
          </DialogHeader>
          <div className="p-6">
            <p className="text-foreground">
              Êtes-vous sûr de vouloir supprimer le bon n° <span className="font-bold text-foreground">{receiptToDelete?.receipt_number}</span> ?
              <br/><br/>
              Cette action est irréversible et supprimera toutes les lignes associées.
            </p>
          </div>
          <DialogFooter className="p-6 border-t border-border bg-muted/50 gap-3">
            <Button 
              variant="outline" 
              onClick={() => setIsDeleteModalOpen(false)}
              className="bg-transparent border-border text-foreground hover:bg-muted/50"
            >
              Annuler
            </Button>
            <Button 
              onClick={handleDeleteConfirm}
              disabled={deleteMutation.isPending}
              className="bg-destructive hover:bg-destructive text-destructive-foreground font-bold shadow-lg shadow-destructive/20"
            >
               {deleteMutation.isPending ? 'Suppression...' : 'Supprimer définitivement'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
