import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatCurrency } from '@/lib/utils';

interface StatsCardProps {
  label: string;
  value: number;
  icon: LucideIcon;
  color: 'blue' | 'emerald' | 'rose' | 'amber';
}

export function StatsCard({ label, value, icon: Icon, color }: StatsCardProps) {
  const colorMap = {
    blue: {
      text: "text-primary",
      bg: "bg-primary/10",
      border: "border-primary",
      icon: "text-primary"
    },
    emerald: {
      text: "text-success",
      bg: "bg-success/10",
      border: "border-success",
      icon: "text-success"
    },
    rose: {
      text: "text-destructive",
      bg: "bg-destructive/10",
      border: "border-destructive",
      icon: "text-destructive"
    },
    amber: {
      text: "text-warning",
      bg: "bg-warning/10",
      border: "border-warning",
      icon: "text-warning"
    }
  };

  const colors = colorMap[color];

  return (
    <Card className={cn("overflow-hidden border-none shadow-lg dark:bg-slate-900/50 backdrop-blur-sm", colors.bg)}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
            <h3 className={cn("text-2xl font-black", colors.text)}>
              {formatCurrency(value)}
            </h3>
          </div>
          <div className={cn("p-3 rounded-2xl bg-card dark:bg-slate-800 shadow-sm", colors.icon)}>
            <Icon className="h-6 w-6" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
