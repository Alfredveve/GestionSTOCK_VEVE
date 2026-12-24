import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Package, TrendingUp, AlertTriangle, Store, BarChart3, ArrowUpDown } from 'lucide-react';
import inventoryService from '@/services/inventoryService';
import type { GlobalStockStats } from '@/types';
import { toast } from 'sonner';
import { formatCurrency } from '@/lib/formatters';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';

export function GlobalStockDashboard() {
  const [stats, setStats] = useState<GlobalStockStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      setLoading(true);
      const data = await inventoryService.getGlobalStockStats();
      setStats(data);
    } catch (error) {
      console.error('Erreur lors du chargement des statistiques:', error);
      toast.error('Impossible de charger les statistiques globales');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <p className="text-muted-foreground">Aucune donnée disponible</p>
      </div>
    );
  }


  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-foreground uppercase leading-tight">Tableau de Bord Global</h1>
          <p className="text-[10px] sm:text-xs text-muted-foreground mt-1 font-medium">Vue d'ensemble consolidée de tous les points de vente</p>
        </div>
        <button
          onClick={loadStats}
          className="w-full sm:w-auto px-6 py-2.5 bg-primary text-primary-foreground rounded-xl hover:bg-primary transition-all shadow-lg shadow-primary font-bold text-sm"
        >
          Actualiser
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
        <Card className="bg-linear-to-br from-primary to-primary text-primary-foreground">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Produits</CardTitle>
            <Package className="h-5 w-5 opacity-80" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.summary.total_products}</div>
            <p className="text-xs opacity-80 mt-1">Produits référencés</p>
          </CardContent>
        </Card>

        <Card className="bg-linear-to-br from-success to-success text-success-foreground lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Valeur Totale</CardTitle>
            <TrendingUp className="h-5 w-5 opacity-80" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(stats.summary.total_stock_value)}</div>
            <p className="text-xs opacity-80 mt-1">Valeur du stock global</p>
          </CardContent>
        </Card>

        <Card className="bg-linear-to-br from-primary to-primary text-primary-foreground">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">En Stock</CardTitle>
            <Package className="h-5 w-5 opacity-80" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.summary.products_in_stock}</div>
            <p className="text-xs opacity-80 mt-1">Produits disponibles</p>
          </CardContent>
        </Card>

        <Card className="bg-linear-to-br from-warning to-warning text-foreground">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Stock Faible</CardTitle>
            <AlertTriangle className="h-5 w-5 opacity-80" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.summary.products_low_stock}</div>
            <p className="text-xs opacity-80 mt-1">Produits à réapprovisionner</p>
          </CardContent>
        </Card>

        <Card className="bg-linear-to-br from-destructive to-destructive text-destructive-foreground">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Rupture</CardTitle>
            <AlertTriangle className="h-5 w-5 opacity-80" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.summary.products_out_of_stock}</div>
            <p className="text-xs opacity-80 mt-1">Produits en rupture</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Stock by Point of Sale */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Store className="h-5 w-5 text-primary" />
              Répartition par Point de Vente
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={stats.by_point_of_sale}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="code" />
                <YAxis />
                <Tooltip 
                  formatter={(value: number | undefined, name: string | undefined) => {
                    if (name === 'total_value') return formatCurrency(value || 0);
                    return value || 0;
                  }}
                  labelFormatter={(label) => `Point de vente: ${label}`}
                />
                <Legend />
                <Bar dataKey="total_quantity" fill="#6366f1" name="Quantité totale" />
                <Bar dataKey="product_count" fill="#8b5cf6" name="Nb. produits" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Top Products by Value */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-success" />
              Top 10 Produits par Valeur
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 max-h-[300px] overflow-y-auto">
              {stats.top_products_by_value.map((product, index) => (
                <div key={product.id} className="flex items-center justify-between p-3 bg-muted rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center w-8 h-8 bg-primary/15 text-primary rounded-full font-bold text-sm">
                      {index + 1}
                    </div>
                    <div>
                      <p className="font-medium text-foreground">{product.name}</p>
                      <p className="text-xs text-muted-foreground">{product.sku} • {product.total_quantity} unités</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-success">{formatCurrency(product.stock_value)}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Point of Sale Details Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Store className="h-5 w-5 text-primary" />
            Détails par Point de Vente
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-4 font-semibold text-muted-foreground">Point de Vente</th>
                  <th className="hidden sm:table-cell text-left py-3 px-4 font-semibold text-muted-foreground">Code</th>
                  <th className="hidden lg:table-cell text-left py-3 px-4 font-semibold text-muted-foreground">Ville</th>
                  <th className="hidden md:table-cell text-right py-3 px-4 font-semibold text-muted-foreground">Nb. Produits</th>
                  <th className="text-right py-3 px-4 font-semibold text-muted-foreground">Quantité Totale</th>
                  <th className="text-right py-3 px-4 font-semibold text-muted-foreground">Valeur Totale</th>
                </tr>
              </thead>
              <tbody>
                {stats.by_point_of_sale.map((pos) => (
                  <tr key={pos.id} className="border-b border-border hover:bg-muted">
                    <td className="py-3 px-4 font-medium text-foreground">{pos.name}</td>
                    <td className="hidden sm:table-cell py-3 px-4 text-muted-foreground">{pos.code}</td>
                    <td className="hidden lg:table-cell py-3 px-4 text-muted-foreground">{pos.city}</td>
                    <td className="hidden md:table-cell py-3 px-4 text-right text-foreground">{pos.product_count}</td>
                    <td className="py-3 px-4 text-right text-foreground">{pos.total_quantity}</td>
                    <td className="py-3 px-4 text-right font-semibold text-success">
                      {formatCurrency(pos.total_value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Imbalanced Products */}
      {stats.imbalanced_products.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ArrowUpDown className="h-5 w-5 text-warning" />
              Produits avec Stock Déséquilibré
            </CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Produits avec une grande différence de stock entre les points de vente
            </p>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {stats.imbalanced_products.map((product) => (
                <div key={product.id} className="border border-border rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h4 className="font-semibold text-foreground">{product.name}</h4>
                      <p className="text-sm text-muted-foreground">{product.sku} • Stock total: {product.total_stock} unités</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-muted-foreground">Écart: <span className="font-bold text-warning">{product.variance}</span></p>
                      <p className="text-xs text-muted-foreground">Max: {product.max_stock} | Min: {product.min_stock}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {product.distribution.map((dist, idx) => (
                      <div key={idx} className="bg-muted p-2 rounded">
                        <p className="text-xs font-medium text-muted-foreground">{dist.point_of_sale__code}</p>
                        <p className="text-lg font-bold text-primary">{dist.quantity}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Low Stock Alerts */}
      {stats.low_stock_alerts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-warning" />
              Alertes de Stock Faible ({stats.low_stock_alerts.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-3 px-4 font-semibold text-muted-foreground">Produit</th>
                    <th className="hidden sm:table-cell text-left py-3 px-4 font-semibold text-muted-foreground">SKU</th>
                    <th className="hidden md:table-cell text-left py-3 px-4 font-semibold text-muted-foreground">Point de Vente</th>
                    <th className="text-right py-3 px-4 font-semibold text-muted-foreground">Quantité</th>
                    <th className="hidden lg:table-cell text-right py-3 px-4 font-semibold text-muted-foreground">Seuil</th>
                    <th className="text-center py-3 px-4 font-semibold text-muted-foreground">Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.low_stock_alerts.map((alert, index) => (
                    <tr key={index} className="border-b border-border hover:bg-muted">
                      <td className="py-3 px-4 font-medium text-foreground">{alert.product_name}</td>
                      <td className="hidden sm:table-cell py-3 px-4 text-muted-foreground">{alert.sku}</td>
                      <td className="hidden md:table-cell py-3 px-4 text-muted-foreground">{alert.pos_name}</td>
                      <td className="py-3 px-4 text-right">
                        <span className="font-semibold text-warning">{alert.quantity}</span>
                      </td>
                      <td className="hidden lg:table-cell py-3 px-4 text-right text-muted-foreground">{alert.reorder_level}</td>
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          alert.status === 'low_stock' 
                            ? 'bg-warning/15 text-warning' 
                            : 'bg-destructive/15 text-destructive'
                        }`}>
                          {alert.status === 'low_stock' ? 'Stock Faible' : 'Critique'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
