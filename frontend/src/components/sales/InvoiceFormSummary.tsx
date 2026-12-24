import { Percent, FileText, Loader2, Save } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from '@/lib/formatters';

interface InvoiceFormSummaryProps {
  subtotal: number;
  globalDiscount: number;
  setGlobalDiscount: (value: number) => void;
  total: number;
  notes: string;
  setNotes: (value: string) => void;
  onSave: (status: 'draft' | 'sent') => void;
  isPending: boolean;
  isEdit: boolean;
  canSave: boolean;
}

export function InvoiceFormSummary({
  subtotal,
  globalDiscount,
  setGlobalDiscount,
  total,
  notes,
  setNotes,
  onSave,
  isPending,
  isEdit,
  canSave
}: InvoiceFormSummaryProps) {
  return (
    <div className="bg-muted border-t border-border p-5 space-y-4 shrink-0 shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.05)]">
         
         {/* Subtotal & Discount */}
         <div className="space-y-2">
            <div className="flex justify-between items-center text-xs font-medium text-muted-foreground">
               <span>Sous-total</span>
               <span className="font-mono">{formatCurrency(subtotal)}</span>
            </div>
            
            <div className="flex justify-between items-center">
               <div className="flex items-center gap-2 text-xs font-bold text-destructive">
                  <Percent className="h-3.5 w-3.5" /> Remise
               </div>
               <div className="flex items-center w-28 relative">
                  <Input 
                     type="number" 
                     value={globalDiscount} 
                     onChange={(e) => setGlobalDiscount(parseFloat(e.target.value) || 0)}
                     className="h-8 text-right pr-9 bg-card border-destructive focus:ring-destructive text-xs font-bold text-destructive"
                  />
                  <span className="absolute right-3 text-[9px] text-destructive font-bold">GNF</span>
               </div>
            </div>
            
            {/* Visual Separator */}
            <div className="border-b border-border border-dashed my-3" />

             <div className="flex justify-between items-end">
               <span className="text-sm font-black uppercase tracking-wider text-muted-foreground">Total à Payer</span>
               <div className="text-right">
                  <span className="block text-2xl font-black text-foreground font-mono tracking-tighter leading-none">
                     {formatCurrency(total)}
                  </span>
               </div>
            </div>
         </div>

         {/* Notes */}
         <div className="relative">
            <FileText className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Textarea 
               placeholder="Notes ou instructions pour la facture..." 
               value={notes} 
               onChange={(e) => setNotes(e.target.value)}
               className="pl-10 min-h-[60px] max-h-[100px] text-xs bg-card border-border resize-none focus:ring-1 focus:ring-primary"
            />
         </div>

         {/* Action Buttons */}
         <div className="grid grid-cols-2 gap-3 pt-2">
            <Button 
               variant="outline" 
               onClick={() => onSave('draft')}
               disabled={isPending || !canSave}
               className="h-12 border-border text-muted-foreground hover:bg-muted hover:text-foreground font-bold rounded-xl"
            >
               Brouillon
            </Button>
            <Button 
               onClick={() => onSave('sent')}
               disabled={isPending || !canSave}
               className="h-12 bg-primary hover:bg-primary text-primary-foreground font-bold shadow-lg shadow-primary rounded-xl"
            >
               {isPending ? <Loader2 className="h-5 w-5 animate-spin mr-2" /> : <Save className="h-5 w-5 mr-2" />}
               {isEdit ? 'Mettre à jour' : 'Valider la Vente'}
            </Button>
         </div>
    </div>
  );
}
