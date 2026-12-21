import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import inventoryService from '@/services/inventoryService';

import { PackageSearch, RefreshCw, Download, History, FileSpreadsheet, FileText } from 'lucide-react';

import { Button } from '@/components/ui/button';

import type { StockMovement } from '@/types';
import { StockStatusTab } from './stock-movements/StockStatusTab';
import { MovementFormTab } from './stock-movements/MovementFormTab';
import { HistoryTab } from './stock-movements/HistoryTab';
import { printStyles } from './stock-movements/helpers';
import { cn } from '@/lib/utils';

import { useSearchParams } from 'react-router-dom';
import { ClipboardCheck, ArrowLeftRight } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import type { CommonQueryParams } from '@/types';
import { toast } from 'sonner';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export function StockMovementsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'status';

  const [filterType, setFilterType] = useState<'all' | 'entry' | 'exit' | 'adjustment' | 'transfer' | 'return' | 'defective'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilterMode, setDateFilterMode] = useState<'all' | 'single' | 'range'>('all');
  const [singleDate, setSingleDate] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [stockPage, setStockPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);

  const { data: movements, isLoading: isLoadingMovements, refetch: refetchMovements } = useQuery({
    queryKey: ['stock-movements', historyPage, filterType, searchQuery, dateFilterMode, singleDate, startDate, endDate],
    queryFn: () => {
      const params: CommonQueryParams = { 
        page: historyPage, 
        movement_type: filterType === 'all' ? undefined : filterType,
        search: searchQuery || undefined
      };
      
      if (dateFilterMode === 'single' && singleDate) {
        params.date = singleDate;
      } else if (dateFilterMode === 'range') {
        if (startDate) params.start_date = startDate;
        if (endDate) params.end_date = endDate;
      }
      
      return inventoryService.getStockMovements(params);
    },
    placeholderData: (previousData) => previousData,
  });

  // Fetch all products for the dropdown (without pagination)
  const { 
    data: allProducts, 
    isLoading: isLoadingAllProducts,
    isError: isErrorProducts,
    refetch: refetchAllProducts 
  } = useQuery({
    queryKey: ['products-all-for-dropdown'],
    queryFn: () => inventoryService.getProducts({ 
      page_size: 1000 // Fetch all products for dropdown
    }),
  });

  // Fetch paginated products for the stock status table
  const { data: products, isLoading: isLoadingProducts, refetch: refetchProducts } = useQuery({
    queryKey: ['products-stock', stockPage, searchQuery],
    queryFn: () => inventoryService.getProducts({ 
      page_size: 10, 
      page: stockPage,
      search: searchQuery || undefined
    }),
    placeholderData: (previousData) => previousData,
  });

  const handleTabChange = (value: string) => {
    setSearchParams({ tab: value });
  };

  // Export functions
  const handleExportPDF = () => {
    if (activeTab !== 'history') {
      setSearchParams({ tab: 'history' });
      toast.info("Préparation de l'impression...");
      // Wait for the tab to switch and content to render
      setTimeout(() => {
        window.print();
      }, 500);
      return;
    }
    window.print();
  };

  const handleExportExcel = () => {
    if (!movements?.results || movements.results.length === 0) {
      toast.error('Aucune donnée à exporter');
      return;
    }

    // Prepare CSV data
    // Prepare CSV data
    const headers = ['Date', 'Heure', 'Produit', 'Type', 'Magasin Source', 'Magasin Destination', 'Quantité', 'Référence'];
    const rows = movements.results.map((m: StockMovement) => [
      new Date(m.created_at).toLocaleDateString('fr-FR'),
      new Date(m.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      m.product_name,
      m.type_display,
      m.from_pos_name,
      m.to_pos_name || '-',
      m.quantity,
      m.reference || '-'
    ]);

    // Create CSV content with BOM for Excel compatibility and semicolon separator
    const csvContent = '\uFEFF' + [
      headers.join(';'),
      ...rows.map(row => row.map(cell => {
        // Handle cells that might contain the separator or quotes
        const cellStr = String(cell);
        if (cellStr.includes(';') || cellStr.includes('"') || cellStr.includes('\n')) {
          return `"${cellStr.replace(/"/g, '""')}"`;
        }
        return cellStr;
      }).join(';'))
    ].join('\n');

    // Create and download file
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `mouvements_stock_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Export Excel réussi!');
  };

  const handleClearDateFilters = () => {
    setDateFilterMode('all');
    setSingleDate('');
    setStartDate('');
    setEndDate('');
    setHistoryPage(1);
  };

  // Derived state for stats
  const totalMovements = movements?.count || 0;
  const entriesCount = movements?.results?.filter((m: StockMovement) => m.movement_type === 'entry').length || 0;
  const stockOutCount = movements?.results?.filter((m: StockMovement) => m.movement_type === 'exit').length || 0;

  const filteredMovements = movements?.results || [];

  return (
    <>
      {/* Inject print styles */}
      <style dangerouslySetInnerHTML={{ __html: printStyles }} />
      
      <div className="min-h-screen bg-[#0a0a0c] text-white p-4 md:p-8 space-y-8 pb-20 rounded-2xl border border-white/5 shadow-2xl">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4" data-print-hide>
        <div>
          <div className="flex items-center gap-3 mb-1">
             <div className="bg-linear-to-br from-indigo-600 to-violet-600 p-2.5 rounded-xl shadow-lg shadow-indigo-500/20">
               <PackageSearch className="h-6 w-6 text-white" />
             </div>
             <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-white">Gestion de Stock</h1>
          </div>
          <p className="text-white/70 ml-1 text-xs sm:text-base">
            Visualisez, suivez et enregistrez les mouvements de votre inventaire.
          </p>
        </div>
        
        <div className="flex gap-2">
           <Button 
             variant="outline" 
             size="sm" 
             className="h-9 bg-white/5 border-white/10 text-white hover:bg-white/10 hover:text-white" 
             onClick={async () => { 
               await Promise.all([refetchMovements(), refetchProducts(), refetchAllProducts()]);
               toast.success("Données actualisées");
             }}
             disabled={isLoadingMovements || isLoadingProducts || isLoadingAllProducts}
           >
             <RefreshCw className={cn("h-4 w-4 mr-2", (isLoadingMovements || isLoadingProducts || isLoadingAllProducts) && "animate-spin")} />
             Actualiser
           </Button>
           <DropdownMenu>
             <DropdownMenuTrigger asChild>
               <Button variant="outline" size="sm" className="h-9 bg-white/5 border-white/10 text-white hover:bg-white/10 hover:text-white">
                 <Download className="h-4 w-4 mr-2" />
                 Exporter
               </Button>
             </DropdownMenuTrigger>
             <DropdownMenuContent align="end" className="bg-gray-900 border-white/10 text-white">
               <DropdownMenuItem onClick={handleExportPDF} className="hover:bg-white/10 cursor-pointer focus:bg-white/10 focus:text-white">
                 <FileText className="h-4 w-4 mr-2" />
                 Exporter en PDF
               </DropdownMenuItem>
               <DropdownMenuItem onClick={handleExportExcel} className="hover:bg-white/10 cursor-pointer focus:bg-white/10 focus:text-white">
                 <FileSpreadsheet className="h-4 w-4 mr-2" />
                 Exporter en Excel
               </DropdownMenuItem>
             </DropdownMenuContent>
           </DropdownMenu>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-8">
        <TabsList className="bg-white/5 border border-white/10 p-1 h-auto sm:h-14 rounded-2xl backdrop-blur-md flex flex-wrap sm:flex-nowrap">
          <TabsTrigger value="status" className="flex-1 sm:flex-none rounded-xl px-4 sm:px-6 py-2 sm:h-full data-[state=active]:bg-indigo-600 data-[state=active]:text-white data-[state=active]:shadow-lg font-bold transition-all gap-2 text-xs sm:text-sm">
            <ClipboardCheck className="h-4 w-4" /> État
          </TabsTrigger>
          <TabsTrigger value="history" className="flex-1 sm:flex-none rounded-xl px-4 sm:px-6 py-2 sm:h-full data-[state=active]:bg-indigo-600 data-[state=active]:text-white data-[state=active]:shadow-lg font-bold transition-all gap-2 text-xs sm:text-sm">
            <History className="h-4 w-4" /> Historique
          </TabsTrigger>
          <TabsTrigger value="movements" className="flex-1 sm:flex-none rounded-xl px-4 sm:px-6 py-2 sm:h-full data-[state=active]:bg-indigo-600 data-[state=active]:text-white data-[state=active]:shadow-lg font-bold transition-all gap-2 text-xs sm:text-sm">
            <ArrowLeftRight className="h-4 w-4" /> E/S
          </TabsTrigger>
        </TabsList>

        <TabsContent value="status" className="space-y-8 focus-visible:outline-none focus-visible:ring-0">
          <StockStatusTab products={products} isLoadingProducts={isLoadingProducts} stockPage={stockPage} setStockPage={setStockPage} />
        </TabsContent>

        <TabsContent value="history" className="space-y-8 focus-visible:outline-none focus-visible:ring-0">
          <HistoryTab
            filterType={filterType} setFilterType={setFilterType}
            searchQuery={searchQuery} setSearchQuery={setSearchQuery}
            dateFilterMode={dateFilterMode} setDateFilterMode={setDateFilterMode}
            singleDate={singleDate} setSingleDate={setSingleDate}
            startDate={startDate} setStartDate={setStartDate}
            endDate={endDate} setEndDate={setEndDate}
            historyPage={historyPage} setHistoryPage={setHistoryPage} setStockPage={setStockPage}
            movements={movements} isLoadingMovements={isLoadingMovements}
            totalMovements={totalMovements} entriesCount={entriesCount} stockOutCount={stockOutCount}
            filteredMovements={filteredMovements}
            handleExportPDF={handleExportPDF} handleExportExcel={handleExportExcel}
            handleClearDateFilters={handleClearDateFilters}
          />
        </TabsContent>

        <TabsContent value="movements" className="focus-visible:outline-none focus-visible:ring-0">
          <MovementFormTab allProducts={allProducts} isLoadingAllProducts={isLoadingAllProducts} isErrorProducts={isErrorProducts} />
        </TabsContent>
      </Tabs>
      </div>
    </>
  );
}
