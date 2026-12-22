import { ArrowDownLeft, ArrowUpRight, RefreshCw, History, Layers, X, PackageSearch } from 'lucide-react';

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
