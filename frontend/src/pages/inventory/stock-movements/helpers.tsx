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
    case 'entry': return "bg-success/10 text-success border-success/20";
    case 'exit': return "bg-destructive/10 text-destructive border-destructive/20";
    case 'transfer': return "bg-primary/10 text-primary border-primary/20";
    case 'return': return "bg-warning/10 text-warning border-warning/20";
    case 'adjustment': return "bg-primary/10 text-primary border-primary/20";
    case 'defective': return "bg-destructive/10 text-destructive border-destructive/20";
    default: return "bg-gray-500/10 text-muted-foreground border-border/20";
  }
};
