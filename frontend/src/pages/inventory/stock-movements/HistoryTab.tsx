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
              <Card className="bg-linear-to-br from-gray-900 to-gray-800 border-white/5 shadow-xl">
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-white/80">Total Mouvements</p>
                    <div className="text-3xl font-bold text-white mt-1">{totalMovements}</div>
                  </div>
                  <div className="h-12 w-12 rounded-full bg-blue-500/10 flex items-center justify-center border border-blue-500/20">
                    <Layers className="h-6 w-6 text-blue-400" />
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
              <Card className="bg-linear-to-br from-gray-900 to-gray-800 border-white/5 shadow-xl">
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-white/80">Entrées (Restock)</p>
                    <div className="text-3xl font-bold text-emerald-400 mt-1">+{entriesCount}</div>
                  </div>
                  <div className="h-12 w-12 rounded-full bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20">
                    <TrendingDown className="h-6 w-6 text-emerald-400" />
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
              <Card className="bg-linear-to-br from-gray-900 to-gray-800 border-white/5 shadow-xl">
                <CardContent className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-white/80">Sorties (Ventes)</p>
                    <div className="text-3xl font-bold text-rose-400 mt-1">-{stockOutCount}</div>
                  </div>
                  <div className="h-12 w-12 rounded-full bg-rose-500/10 flex items-center justify-center border border-rose-500/20">
                    <TrendingUp className="h-6 w-6 text-rose-400" />
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>

          {/* Filters & Search */}
          <div className="space-y-4" data-print-hide>
            {/* Type Filters and Search */}
            <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-white/5 p-4 rounded-xl border border-white/5 backdrop-blur-sm">
              <div className="flex items-center gap-2 bg-black/20 p-1 rounded-lg border border-white/10 w-full sm:w-auto overflow-x-auto no-scrollbar">
                  <button 
                    onClick={() => { setFilterType('all'); setHistoryPage(1); }}
                    className={cn(
                      "px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap",
                      filterType === 'all' ? "bg-white/10 text-white shadow-lg" : "text-white/60 hover:text-white hover:bg-white/5"
                    )}
                  >
                    Tout voir
                  </button>
                  <button 
                    onClick={() => { setFilterType('entry'); setHistoryPage(1); }}
                    className={cn(
                      "px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2",
                      filterType === 'entry' ? "bg-emerald-600 text-white shadow-lg shadow-emerald-500/25" : "text-white/60 hover:text-white hover:bg-white/5"
                    )}
                  >
                    <ArrowDownLeft className="h-3 w-3" /> Entrées
                  </button>
                  <button 
                    onClick={() => { setFilterType('exit'); setHistoryPage(1); }}
                    className={cn(
                      "px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2",
                      filterType === 'exit' ? "bg-rose-600 text-white shadow-lg shadow-rose-500/25" : "text-white/60 hover:text-white hover:bg-white/5"
                    )}
                  >
                    <ArrowUpRight className="h-3 w-3" /> Sorties
                  </button>
              </div>

              <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/50" />
                  <Input 
                    placeholder="Rechercher un mouvement..." 
                    className="pl-10 bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:ring-indigo-500/50"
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
            <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between bg-white/5 p-4 rounded-xl border border-white/5 backdrop-blur-sm">
              {/* Date Filter Mode Selector */}
              <div className="flex items-center gap-2 bg-black/20 p-1 rounded-lg border border-white/10">
                <button 
                  onClick={() => { setDateFilterMode('all'); setHistoryPage(1); }}
                  className={cn(
                    "px-3 py-2 rounded-md text-xs font-medium transition-all whitespace-nowrap",
                    dateFilterMode === 'all' ? "bg-white/10 text-white shadow-lg" : "text-white/60 hover:text-white hover:bg-white/5"
                  )}
                >
                  Toutes dates
                </button>
                <button 
                  onClick={() => { setDateFilterMode('single'); setHistoryPage(1); }}
                  className={cn(
                    "px-3 py-2 rounded-md text-xs font-medium transition-all whitespace-nowrap flex items-center gap-1.5",
                    dateFilterMode === 'single' ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/25" : "text-white/60 hover:text-white hover:bg-white/5"
                  )}
                >
                  <Calendar className="h-3 w-3" /> Date unique
                </button>
                <button 
                  onClick={() => { setDateFilterMode('range'); setHistoryPage(1); }}
                  className={cn(
                    "px-3 py-2 rounded-md text-xs font-medium transition-all whitespace-nowrap flex items-center gap-1.5",
                    dateFilterMode === 'range' ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/25" : "text-white/60 hover:text-white hover:bg-white/5"
                  )}
                >
                  <Calendar className="h-3 w-3" /> Intervalle
                </button>
              </div>

              {/* Date Inputs */}
              <div className="flex items-center gap-2 flex-1">
                {dateFilterMode === 'single' && (
                  <div className="relative flex-1 max-w-xs">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/50 pointer-events-none" />
                    <Input 
                      type="date"
                      value={singleDate}
                      onChange={(e) => { setSingleDate(e.target.value); setHistoryPage(1); }}
                      className="pl-10 bg-black/20 border-white/10 text-white focus:ring-indigo-500/50 h-10"
                    />
                  </div>
                )}
                {dateFilterMode === 'range' && (
                  <>
                    <div className="relative flex-1 max-w-xs">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/50 pointer-events-none" />
                      <Input 
                        type="date"
                        placeholder="Date début"
                        value={startDate}
                        onChange={(e) => { setStartDate(e.target.value); setHistoryPage(1); }}
                        className="pl-10 bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:ring-indigo-500/50 h-10"
                      />
                    </div>
                    <span className="text-white/50 text-sm">à</span>
                    <div className="relative flex-1 max-w-xs">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/50 pointer-events-none" />
                      <Input 
                        type="date"
                        placeholder="Date fin"
                        value={endDate}
                        onChange={(e) => { setEndDate(e.target.value); setHistoryPage(1); }}
                        className="pl-10 bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:ring-indigo-500/50 h-10"
                      />
                    </div>
                  </>
                )}
                {dateFilterMode !== 'all' && (singleDate || startDate || endDate) && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={handleClearDateFilters}
                    className="h-10 text-white/60 hover:text-white hover:bg-white/5"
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
                  className="h-10 bg-white/5 border-white/10 text-white hover:bg-white/10 hover:text-white gap-2"
                >
                  <FileText className="h-4 w-4" />
                  PDF
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleExportExcel}
                  className="h-10 bg-white/5 border-white/10 text-white hover:bg-white/10 hover:text-white gap-2"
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
            
            <Card className="border-white/10 bg-linear-to-b from-gray-900/90 to-black/90 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden">
              <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-white/5 border-b border-white/5">
                  <TableRow className="hover:bg-transparent border-none">
                    <TableHead className="py-4 pl-4 sm:pl-6 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-white text-center sm:text-left">Date</TableHead>
                    <TableHead className="py-4 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-white">Produit</TableHead>
                    <TableHead className="hidden sm:table-cell py-4 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-white">Type</TableHead>
                    <TableHead className="hidden lg:table-cell py-4 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-white">Magasin (S → D)</TableHead>
                    <TableHead className="py-4 text-right text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-white">Qté</TableHead>
                    <TableHead className="hidden md:table-cell py-4 pr-4 sm:pr-6 text-right text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-white">Référence</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoadingMovements ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <TableRow key={i} className="border-white/5">
                        <TableCell className="pl-6"><div className="h-4 w-32 bg-white/5 animate-pulse rounded" /></TableCell>
                        <TableCell><div className="h-4 w-48 bg-white/5 animate-pulse rounded" /></TableCell>
                        <TableCell><div className="h-6 w-24 bg-white/5 animate-pulse rounded-full" /></TableCell>
                        <TableCell className="text-right"><div className="h-4 w-12 bg-white/5 animate-pulse rounded ml-auto" /></TableCell>
                        <TableCell className="pr-6"><div className="h-4 w-24 bg-white/5 animate-pulse rounded ml-auto" /></TableCell>
                      </TableRow>
                    ))
                  ) : filteredMovements?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-64 text-center border-none">
                        <div className="flex flex-col items-center justify-center text-white/50">
                          <PackageSearch className="h-16 w-16 mb-4 stroke-1" />
                          <p className="text-lg font-medium text-white">Aucun mouvement trouvé</p>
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
                          className="group border-b border-white/5 hover:bg-white/2 transition-colors"
                        >
                          <TableCell className="pl-4 sm:pl-6 py-4">
                            <div className="flex flex-col sm:flex-row items-center sm:items-center gap-1 sm:gap-2">
                               <Calendar className="hidden sm:block h-3.5 w-3.5 text-white/60" />
                               <span className="text-[10px] sm:text-sm font-medium text-white whitespace-nowrap">
                                 {new Date(movement.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                               </span>
                               <span className="text-[9px] sm:text-xs text-white bg-white/10 px-1 sm:px-1.5 py-0.5 rounded font-bold">
                                 {new Date(movement.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                               </span>
                            </div>
                          </TableCell>
                          <TableCell className="py-4 max-w-[100px] sm:max-w-none">
                            <div className="flex items-center">
                              <div className="hidden sm:flex h-8 w-8 rounded bg-linear-to-br from-gray-700 to-gray-800 items-center justify-center mr-3 border border-white/10">
                                <span className="text-xs font-bold text-white/80">{movement.product_name.substring(0, 2).toUpperCase()}</span>
                              </div>
                              <div>
                                <div className="font-semibold text-white text-xs sm:text-sm truncate sm:whitespace-normal">{movement.product_name}</div>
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
                            <span className="text-xs font-medium text-white/80">{movement.from_pos_name}</span>
                            {movement.movement_type === 'transfer' && movement.to_pos_name && (
                              <>
                                <ArrowRight className="h-3 w-3 text-white/30" />
                                <span className="text-xs font-bold text-indigo-400">{movement.to_pos_name}</span>
                              </>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right py-4">
                          <span className={cn(
                            "font-mono font-bold text-xs sm:text-sm",
                            movement.movement_type === 'exit' ? "text-rose-400" : 
                            movement.movement_type === 'entry' ? "text-emerald-400" : "text-indigo-400"
                          )}>
                            {movement.movement_type === 'exit' ? '-' : '+'}{movement.quantity}
                          </span>
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-right pr-4 sm:pr-6 py-4">
                           {movement.reference ? (
                             <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono bg-white/10 text-white border border-white/5 font-bold uppercase">
                               {movement.reference}
                             </span>
                           ) : (
                             <span className="text-white/30">-</span>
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
                <div className="flex items-center justify-between px-6 py-4 border-t border-white/5 bg-white/2" data-print-hide>
                  <div className="text-sm text-white/50 font-medium">
                    Affichage de {Math.min(movements.count, (historyPage - 1) * 10 + 1)} à {Math.min(movements.count, historyPage * 10)} sur {movements.count} mouvements
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      disabled={historyPage === 1}
                      onClick={() => setHistoryPage(prev => prev - 1)}
                      className="h-9 w-9 border-white/10 bg-white/5 text-white hover:bg-white/10 disabled:opacity-30 transition-all rounded-lg"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <div className="flex items-center justify-center h-9 min-w-[36px] px-2 rounded-lg bg-indigo-600 text-white text-sm font-bold shadow-lg shadow-indigo-500/20">
                      {historyPage}
                    </div>
                    <Button
                      variant="outline"
                      size="icon"
                      disabled={!movements?.next}
                      onClick={() => setHistoryPage(prev => prev + 1)}
                      className="h-9 w-9 border-white/10 bg-white/5 text-white hover:bg-white/10 disabled:opacity-30 transition-all rounded-lg"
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
