import type { Dispatch, SetStateAction } from 'react';

import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Search, ArrowUpRight, ArrowDownLeft, PackageSearch, Calendar, Layers, TrendingUp, TrendingDown, X, ChevronLeft, ChevronRight, FileSpreadsheet, FileText } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';
import type { StockMovement, PaginatedResponse } from '@/types';

import { getTypeIcon, getTypeColor } from './helpers';
import { cn } from '@/lib/utils';

import { ArrowRight } from 'lucide-react';

export type MovementFilterType = 'all' | 'entry' | 'exit' | 'adjustment' | 'transfer' | 'return' | 'defective';
export type DateFilterMode = 'all' | 'single' | 'range';

export interface HistoryTabProps {
  filterType: MovementFilterType;
  setFilterType: Dispatch<SetStateAction<MovementFilterType>>;
  searchQuery: string;
  setSearchQuery: Dispatch<SetStateAction<string>>;
  dateFilterMode: DateFilterMode;
  setDateFilterMode: Dispatch<SetStateAction<DateFilterMode>>;
  singleDate: string;
  setSingleDate: Dispatch<SetStateAction<string>>;
  startDate: string;
  setStartDate: Dispatch<SetStateAction<string>>;
  endDate: string;
  setEndDate: Dispatch<SetStateAction<string>>;
  historyPage: number;
  setHistoryPage: Dispatch<SetStateAction<number>>;
  setStockPage: Dispatch<SetStateAction<number>>;
  movements?: PaginatedResponse<StockMovement>;
  isLoadingMovements: boolean;
  totalMovements: number;
  entriesCount: number;
  stockOutCount: number;
  filteredMovements: StockMovement[];
  handleExportPDF: () => void;
  handleExportExcel: () => void;
  handleClearDateFilters: () => void;
}

// Onglet « Historique » : statistiques, filtres, export et tableau paginé des mouvements
export function HistoryTab({
  filterType, setFilterType, searchQuery, setSearchQuery,
  dateFilterMode, setDateFilterMode, singleDate, setSingleDate,
  startDate, setStartDate, endDate, setEndDate,
  historyPage, setHistoryPage, setStockPage,
  movements, isLoadingMovements, totalMovements, entriesCount, stockOutCount, filteredMovements,
  handleExportPDF, handleExportExcel, handleClearDateFilters,
}: HistoryTabProps) {
  return (
    <>
          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4" data-print-hide>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              <Card className="bg-linear-to-br from-card to-muted border-border/5 shadow-xl">
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-foreground">Total Mouvements</p>
                    <div className="text-3xl font-bold text-foreground mt-1">{totalMovements}</div>
                  </div>
                  <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center border border-primary/20">
                    <Layers className="h-6 w-6 text-primary" />
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
              <Card className="bg-linear-to-br from-card to-muted border-border/5 shadow-xl">
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-foreground">Entrées (Restock)</p>
                    <div className="text-3xl font-bold text-success mt-1">+{entriesCount}</div>
                  </div>
                  <div className="h-12 w-12 rounded-full bg-success/10 flex items-center justify-center border border-success/20">
                    <TrendingDown className="h-6 w-6 text-success" />
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
              <Card className="bg-linear-to-br from-card to-muted border-border/5 shadow-xl">
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-foreground">Sorties (Ventes)</p>
                    <div className="text-3xl font-bold text-destructive mt-1">-{stockOutCount}</div>
                  </div>
                  <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center border border-destructive/20">
                    <TrendingUp className="h-6 w-6 text-destructive" />
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>

          {/* Filters & Search */}
          <div className="space-y-4" data-print-hide>
            {/* Type Filters and Search */}
            <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-muted/50 p-4 rounded-xl border border-border backdrop-blur-sm">
              <div className="flex items-center gap-2 bg-background/50 p-1 rounded-lg border border-border w-full sm:w-auto overflow-x-auto no-scrollbar">
                  <button 
                    onClick={() => { setFilterType('all'); setHistoryPage(1); }}
                    className={cn(
                      "px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap",
                      filterType === 'all' ? "bg-muted text-foreground shadow-lg" : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    )}
                  >
                    Tout voir
                  </button>
                  <button 
                    onClick={() => { setFilterType('entry'); setHistoryPage(1); }}
                    className={cn(
                      "px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2",
                      filterType === 'entry' ? "bg-success text-success-foreground shadow-lg shadow-success/25" : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    )}
                  >
                    <ArrowDownLeft className="h-3 w-3" /> Entrées
                  </button>
                  <button 
                    onClick={() => { setFilterType('exit'); setHistoryPage(1); }}
                    className={cn(
                      "px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2",
                      filterType === 'exit' ? "bg-destructive text-destructive-foreground shadow-lg shadow-destructive/25" : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    )}
                  >
                    <ArrowUpRight className="h-3 w-3" /> Sorties
                  </button>
              </div>

              <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder="Rechercher un mouvement..." 
                    className="pl-10 bg-background/50 border-border text-foreground placeholder:text-muted-foreground focus:ring-primary/50"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setStockPage(1);
                      setHistoryPage(1);
                    }}
                  />
              </div>
            </div>

            {/* Date Filters and Export Buttons */}
            <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between bg-muted/50 p-4 rounded-xl border border-border backdrop-blur-sm">
              {/* Date Filter Mode Selector */}
              <div className="flex items-center gap-2 bg-background/50 p-1 rounded-lg border border-border">
                <button 
                  onClick={() => { setDateFilterMode('all'); setHistoryPage(1); }}
                  className={cn(
                    "px-3 py-2 rounded-md text-xs font-medium transition-all whitespace-nowrap",
                    dateFilterMode === 'all' ? "bg-muted text-foreground shadow-lg" : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  )}
                >
                  Toutes dates
                </button>
                <button 
                  onClick={() => { setDateFilterMode('single'); setHistoryPage(1); }}
                  className={cn(
                    "px-3 py-2 rounded-md text-xs font-medium transition-all whitespace-nowrap flex items-center gap-1.5",
                    dateFilterMode === 'single' ? "bg-primary text-primary-foreground shadow-lg shadow-primary/25" : "text-muted-foreground hover:text-primary-foreground hover:bg-muted/50"
                  )}
                >
                  <Calendar className="h-3 w-3" /> Date unique
                </button>
                <button 
                  onClick={() => { setDateFilterMode('range'); setHistoryPage(1); }}
                  className={cn(
                    "px-3 py-2 rounded-md text-xs font-medium transition-all whitespace-nowrap flex items-center gap-1.5",
                    dateFilterMode === 'range' ? "bg-primary text-primary-foreground shadow-lg shadow-primary/25" : "text-muted-foreground hover:text-primary-foreground hover:bg-muted/50"
                  )}
                >
                  <Calendar className="h-3 w-3" /> Intervalle
                </button>
              </div>

              {/* Date Inputs */}
              <div className="flex items-center gap-2 flex-1">
                {dateFilterMode === 'single' && (
                  <div className="relative flex-1 max-w-xs">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <Input 
                      type="date"
                      value={singleDate}
                      onChange={(e) => { setSingleDate(e.target.value); setHistoryPage(1); }}
                      className="pl-10 bg-background/50 border-border text-foreground focus:ring-primary/50 h-10"
                    />
                  </div>
                )}
                {dateFilterMode === 'range' && (
                  <>
                    <div className="relative flex-1 max-w-xs">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                      <Input 
                        type="date"
                        placeholder="Date début"
                        value={startDate}
                        onChange={(e) => { setStartDate(e.target.value); setHistoryPage(1); }}
                        className="pl-10 bg-background/50 border-border text-foreground placeholder:text-muted-foreground focus:ring-primary/50 h-10"
                      />
                    </div>
                    <span className="text-muted-foreground text-sm">à</span>
                    <div className="relative flex-1 max-w-xs">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                      <Input 
                        type="date"
                        placeholder="Date fin"
                        value={endDate}
                        onChange={(e) => { setEndDate(e.target.value); setHistoryPage(1); }}
                        className="pl-10 bg-background/50 border-border text-foreground placeholder:text-muted-foreground focus:ring-primary/50 h-10"
                      />
                    </div>
                  </>
                )}
                {dateFilterMode !== 'all' && (singleDate || startDate || endDate) && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={handleClearDateFilters}
                    className="h-10 text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>

              {/* Export Buttons */}
              <div className="flex items-center gap-2">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleExportPDF}
                  className="h-10 bg-muted/50 border-border text-foreground hover:bg-muted hover:text-foreground gap-2"
                >
                  <FileText className="h-4 w-4" />
                  PDF
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleExportExcel}
                  className="h-10 bg-muted/50 border-border text-foreground hover:bg-muted hover:text-foreground gap-2"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Excel
                </Button>
              </div>
            </div>
          </div>

          {/* Movements Table */}
          <div data-print-content>
            <div data-print-header>
              <h1>Historique des Mouvements de Stock</h1>
              <p>Date d'impression: {new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}</p>
            </div>
            
            <Card className="border-border/10 bg-linear-to-b from-gray-900/90 to-black/90 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden">
              <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-muted/50 border-b border-border">
                  <TableRow className="hover:bg-transparent border-none">
                    <TableHead className="py-4 pl-4 sm:pl-6 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-foreground text-center sm:text-left">Date</TableHead>
                    <TableHead className="py-4 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-foreground">Produit</TableHead>
                    <TableHead className="hidden sm:table-cell py-4 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-foreground">Type</TableHead>
                    <TableHead className="hidden lg:table-cell py-4 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-foreground">Magasin (S → D)</TableHead>
                    <TableHead className="py-4 text-right text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-foreground">Qté</TableHead>
                    <TableHead className="hidden md:table-cell py-4 pr-4 sm:pr-6 text-right text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-foreground">Référence</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoadingMovements ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <TableRow key={i} className="border-border/5">
                        <TableCell className="pl-6"><div className="h-4 w-32 bg-muted/50 animate-pulse rounded" /></TableCell>
                        <TableCell><div className="h-4 w-48 bg-muted/50 animate-pulse rounded" /></TableCell>
                        <TableCell><div className="h-6 w-24 bg-muted/50 animate-pulse rounded-full" /></TableCell>
                        <TableCell className="text-right"><div className="h-4 w-12 bg-muted/50 animate-pulse rounded ml-auto" /></TableCell>
                        <TableCell className="pr-6"><div className="h-4 w-24 bg-muted/50 animate-pulse rounded ml-auto" /></TableCell>
                      </TableRow>
                    ))
                  ) : filteredMovements?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-64 text-center border-none">
                        <div className="flex flex-col items-center justify-center text-muted-foreground">
                          <PackageSearch className="h-16 w-16 mb-4 stroke-1" />
                          <p className="text-lg font-medium text-foreground">Aucun mouvement trouvé</p>
                          <p className="text-sm">Essayez de modifier vos filtres ou votre recherche.</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    <AnimatePresence mode='popLayout'>
                      {filteredMovements?.map((movement: StockMovement, index: number) => (
                        <motion.tr
                          key={movement.id}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 20 }}
                          transition={{ delay: index * 0.05 }}
                          className="group border-b border-border hover:bg-muted/50 transition-colors"
                        >
                          <TableCell className="pl-4 sm:pl-6 py-4">
                            <div className="flex flex-col sm:flex-row items-center sm:items-center gap-1 sm:gap-2">
                               <Calendar className="hidden sm:block h-3.5 w-3.5 text-muted-foreground" />
                               <span className="text-[10px] sm:text-sm font-medium text-foreground whitespace-nowrap">
                                 {new Date(movement.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                               </span>
                               <span className="text-[9px] sm:text-xs text-foreground bg-muted px-1 sm:px-1.5 py-0.5 rounded font-bold">
                                 {new Date(movement.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                               </span>
                            </div>
                          </TableCell>
                          <TableCell className="py-4 max-w-[100px] sm:max-w-none">
                            <div className="flex items-center">
                              <div className="hidden sm:flex h-8 w-8 rounded bg-linear-to-br from-gray-700 to-muted items-center justify-center mr-3 border border-border/10">
                                <span className="text-xs font-bold text-foreground">{movement.product_name.substring(0, 2).toUpperCase()}</span>
                              </div>
                              <div>
                                <div className="font-semibold text-foreground text-xs sm:text-sm truncate sm:whitespace-normal">{movement.product_name}</div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="hidden sm:table-cell py-4">
                            <Badge 
                              variant="outline" 
                              className={cn(
                                "gap-1.5 pl-1.5 pr-2.5 py-0.5 md:py-1 text-[10px] sm:text-[11px] uppercase tracking-wider font-bold border",
                                getTypeColor(movement.movement_type)
                              )}
                            >
                              {getTypeIcon(movement.movement_type)}
                              {movement.type_display}
                            </Badge>
                          </TableCell>
                        <TableCell className="hidden lg:table-cell py-4">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-foreground">{movement.from_pos_name}</span>
                            {movement.movement_type === 'transfer' && movement.to_pos_name && (
                              <>
                                <ArrowRight className="h-3 w-3 text-muted-foreground" />
                                <span className="text-xs font-bold text-primary">{movement.to_pos_name}</span>
                              </>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right py-4">
                          <span className={cn(
                            "font-mono font-bold text-xs sm:text-sm",
                            movement.movement_type === 'exit' ? "text-destructive" : 
                            movement.movement_type === 'entry' ? "text-success" : "text-primary"
                          )}>
                            {movement.movement_type === 'exit' ? '-' : '+'}{movement.quantity}
                          </span>
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-right pr-4 sm:pr-6 py-4">
                           {movement.reference ? (
                             <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono bg-muted text-foreground border border-border font-bold uppercase">
                               {movement.reference}
                             </span>
                           ) : (
                             <span className="text-muted-foreground">-</span>
                           )}
                        </TableCell>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  )}
                </TableBody>
              </Table>

              {/* Pagination Historique */}
              {movements?.count && movements.count > 10 && (
                <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/50" data-print-hide>
                  <div className="text-sm text-muted-foreground font-medium">
                    Affichage de {Math.min(movements.count, (historyPage - 1) * 10 + 1)} à {Math.min(movements.count, historyPage * 10)} sur {movements.count} mouvements
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      disabled={historyPage === 1}
                      onClick={() => setHistoryPage(prev => prev - 1)}
                      className="h-9 w-9 border-border bg-muted/50 text-foreground hover:bg-muted disabled:opacity-30 transition-all rounded-lg"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <div className="flex items-center justify-center h-9 min-w-[36px] px-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/20">
                      {historyPage}
                    </div>
                    <Button
                      variant="outline"
                      size="icon"
                      disabled={!movements?.next}
                      onClick={() => setHistoryPage(prev => prev + 1)}
                      className="h-9 w-9 border-border bg-muted/50 text-foreground hover:bg-muted disabled:opacity-30 transition-all rounded-lg"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          </div>
    </>
  );
}
