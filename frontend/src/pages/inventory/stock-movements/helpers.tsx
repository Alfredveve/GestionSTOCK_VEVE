import { ArrowDownLeft, ArrowUpRight, RefreshCw, History, Layers, X, PackageSearch } from 'lucide-react';

// Styles d'impression de l'historique (injectés dans une balise <style>)
export const printStyles = `
    @media print {
      @page {
        margin: 1cm;
        size: A4 landscape;
      }

      body {
        visibility: hidden;
        background: white !important;
        color: black !important;
      }

      /* Hide everything by default */
      * {
        visibility: hidden;
      }

      /* Show print content and its children */
      [data-print-content],
      [data-print-content] * {
        visibility: visible !important;
      }

      /* Position the print content */
      [data-print-content] {
        position: fixed;
        left: 0;
        top: 0;
        width: 100%;
        min-height: 100%; /* Ensure it takes full height */
        margin: 0;
        padding: 0;
        background: white !important;
        color: black !important;
        z-index: 9999;
      }

      /* Ensure text is black and readable */
      [data-print-content] table,
      [data-print-content] th,
      [data-print-content] td,
      [data-print-content] div,
      [data-print-content] span,
      [data-print-content] p,
      [data-print-content] h1 {
        color: black !important;
        text-shadow: none !important;
      }

      /* Table styling */
      table {
        width: 100% !important;
        border-collapse: collapse !important;
      }

      th, td {
        border: 1px solid #ccc !important;
        padding: 8px !important;
        text-align: left !important;
      }

      th {
        background-color: #f0f0f0 !important;
        font-weight: bold !important;
      }

      /* Hide UI elements that shouldn't print */
      [data-print-hide] {
        display: none !important;
      }

      /* Reset effects */
      * {
        box-shadow: none !important;
        transition: none !important;
      }
    }
  `;

export const getTypeIcon = (type: string) => {
  switch (type) {
    case 'entry': return <ArrowDownLeft className="h-3 w-3" />;
    case 'exit': return <ArrowUpRight className="h-3 w-3" />;
    case 'transfer': return <RefreshCw className="h-3 w-3" />;
    case 'return': return <History className="h-3 w-3" />;
    case 'adjustment': return <Layers className="h-3 w-3" />;
    case 'defective': return <X className="h-3 w-3" />;
    default: return <PackageSearch className="h-3 w-3" />;
  }
};

export const getTypeColor = (type: string) => {
  switch (type) {
    case 'entry': return "bg-emerald-500/10 text-emerald-500 border-emerald-500/20";
    case 'exit': return "bg-rose-500/10 text-rose-500 border-rose-500/20";
    case 'transfer': return "bg-indigo-500/10 text-indigo-500 border-indigo-500/20";
    case 'return': return "bg-amber-500/10 text-amber-500 border-amber-500/20";
    case 'adjustment': return "bg-purple-500/10 text-purple-500 border-purple-500/20";
    case 'defective': return "bg-red-500/10 text-red-500 border-red-500/20";
    default: return "bg-gray-500/10 text-gray-500 border-gray-500/20";
  }
};
