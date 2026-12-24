import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Loader2,
  Store, 
  Search, 
  MapPin, 
  Phone, 
  User, 
  Edit2, 
  Trash2, 
  MoreVertical,
  Plus
} from 'lucide-react';
import inventoryService from '@/services/inventoryService';
import salesService from '@/services/salesService';
import type { PointOfSale } from '@/types';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from 'sonner';
import { getApiErrorMessage, getErrorText } from '@/lib/utils';

export function PointsOfSalePage() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedPOS, setSelectedPOS] = useState<PointOfSale | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    address: '',
    city: '',
    phone: '',
    manager: null as number | null,
    manager_name: '',
    is_active: true,
    is_warehouse: false,
  });

  // Fetch Points of Sale
  const { data: posData, isLoading, isError } = useQuery({
    queryKey: ['points-of-sale'],
    queryFn: () => salesService.getPointsOfSale({ page_size: 100 }),
  });

  // Fetch Users
  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: inventoryService.getUsers,
  });

  const pointsOfSale = Array.isArray(posData) ? posData : (posData?.results || []);

  const filteredPOS = pointsOfSale.filter((pos: PointOfSale) => 
    pos.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    pos.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    pos.city?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Mutations
  const createMutation = useMutation({
    mutationFn: salesService.createPointOfSale,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['points-of-sale'] });
      setIsCreateModalOpen(false);
      resetForm();
      toast.success('Point de vente créé avec succès');
    },
    onError: (err: unknown) => {
      const errorMsg = getApiErrorMessage(err) || getErrorText(err) || 'Erreur lors de la création du point de vente';
      toast.error(errorMsg);
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<PointOfSale> }) => 
      salesService.updatePointOfSale(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['points-of-sale'] });
      setIsEditModalOpen(false);
      resetForm();
      toast.success('Point de vente mis à jour avec succès');
    },
    onError: (err: unknown) => {
      const errorMsg = getApiErrorMessage(err) || getErrorText(err) || 'Erreur lors de la mise à jour du point de vente';
      toast.error(errorMsg);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: salesService.deletePointOfSale,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['points-of-sale'] });
      setIsDeleteModalOpen(false);
      setSelectedPOS(null);
      toast.success('Point de vente supprimé avec succès');
    },
    onError: () => {
      toast.error('Erreur lors de la suppression du point de vente');
    }
  });

  const resetForm = () => {
    setFormData({
      name: '',
      code: '',
      address: '',
      city: '',
      phone: '',
      manager: null,
      manager_name: '',
      is_active: true,
      is_warehouse: false,
    });
    setSelectedPOS(null);
  };

  const openCreateModal = () => {
    resetForm();
    setIsCreateModalOpen(true);
  };

  const openEditModal = (pos: PointOfSale) => {
    setSelectedPOS(pos);
    setFormData({
      name: pos.name,
      code: pos.code,
      address: pos.address || '',
      city: pos.city || '',
      phone: pos.phone || '',
      manager: pos.manager,
      manager_name: pos.manager_name || '',
      is_active: pos.is_active,
      is_warehouse: pos.is_warehouse,
    });
    setIsEditModalOpen(true);
  };

  const openDeleteModal = (pos: PointOfSale) => {
    setSelectedPOS(pos);
    setIsDeleteModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent, isEdit: boolean) => {
    e.preventDefault();
    const data = {
      ...formData,
      manager: formData.manager || null
    };
    
    if (isEdit && selectedPOS) {
      updateMutation.mutate({ id: selectedPOS.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  return (
    <div className="min-h-screen bg-black">
      <div className="space-y-8 animate-in fade-in duration-700 p-6 max-w-[1600px] mx-auto font-sans text-muted-foreground">
      
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-4xl font-extrabold tracking-tight text-foreground flex items-center gap-4">
            <div className="p-3 rounded-2xl bg-linear-to-br from-primary/20 to-primary/20 border border-primary/30 shadow-2xl shadow-primary/20">
              <Store className="h-8 w-8 text-primary" />
            </div>
            Points de Vente
          </h2>
          <p className="mt-2 text-muted-foreground text-lg">Gérez vos emplacements physiques et entrepôts.</p>
        </div>
        
        <Button 
          onClick={openCreateModal}
          className="h-12 px-8 rounded-xl shadow-lg shadow-primary/30 bg-linear-to-r from-primary to-primary hover:from-primary hover:to-primary text-primary-foreground font-semibold transition-all duration-300 hover:scale-105 active:scale-95 text-base"
        >
          <Plus className="mr-2 h-5 w-5" />
          Nouveau Point de Vente
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-none bg-card/50 backdrop-blur-xl ring-1 ring-border shadow-xl hover:bg-card/70 transition-colors duration-300 overflow-hidden relative group">
          <CardContent className="p-8">
            <div className="flex items-center gap-4 mb-2">
              <div className="p-3 rounded-xl bg-primary/10 text-primary">
                <Store className="h-6 w-6" />
              </div>
              <p className="text-muted-foreground font-medium uppercase tracking-wider text-sm">Total POS</p>
            </div>
            <div className="text-4xl font-black text-foreground tracking-tight">
              {pointsOfSale.length}
            </div>
          </CardContent>
        </Card>

        <Card className="border-none bg-card/50 backdrop-blur-xl ring-1 ring-border shadow-xl hover:bg-card/70 transition-colors duration-300 overflow-hidden relative group">
          <CardContent className="p-8">
            <div className="flex items-center gap-4 mb-2">
               <div className="p-3 rounded-xl bg-success/10 text-success">
                <div className="h-2 w-2 rounded-full bg-success animate-pulse" />
              </div>
              <p className="text-muted-foreground font-medium uppercase tracking-wider text-sm">Actifs</p>
            </div>
            <div className="text-4xl font-black text-foreground tracking-tight">
              {pointsOfSale.filter((p: PointOfSale) => p.is_active).length}
            </div>
          </CardContent>
        </Card>

         <Card className="border-none bg-card/50 backdrop-blur-xl ring-1 ring-border shadow-xl hover:bg-card/70 transition-colors duration-300 overflow-hidden relative group">
          <CardContent className="p-8">
            <div className="flex items-center gap-4 mb-2">
               <div className="p-3 rounded-xl bg-warning/10 text-warning">
                <MapPin className="h-6 w-6" />
              </div>
              <p className="text-muted-foreground font-medium uppercase tracking-wider text-sm">Entrepôts</p>
            </div>
            <div className="text-4xl font-black text-foreground tracking-tight">
              {pointsOfSale.filter((p: PointOfSale) => p.is_warehouse).length}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tool Bar */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-card/30 p-4 rounded-2xl border border-border backdrop-blur-sm">
        <div className="relative w-full md:w-96 group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground group-focus-within:text-primary transition-colors duration-300" />
          <Input 
            placeholder="Rechercher un point de vente..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-12 h-12 bg-card/50 border-transparent focus:border-primary/50 focus:ring-2 focus:ring-primary/20 rounded-xl text-muted-foreground placeholder:text-muted-foreground transition-all duration-300"
          />
        </div>
        <div className="text-sm text-muted-foreground font-medium">
            Affichage de <span className="text-foreground font-bold">{filteredPOS.length}</span> résultats
        </div>
      </div>

      {/* Content Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {isError && (
          <div className="bg-destructive/10 border border-destructive/50 rounded-xl p-4 text-center text-destructive mb-8">
            Une erreur est survenue lors du chargement des points de vente. Veuillez réessayer plus tard.
          </div>
        )}

        {isLoading ? (
           Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-48 w-full bg-card animate-pulse rounded-2xl" />
          ))
        ) : filteredPOS.length === 0 ? (
          <div className="col-span-full text-center py-20 bg-card/30 rounded-3xl border border-dashed border-border">
            <Store className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-xl font-bold text-muted-foreground">Aucun point de vente trouvé</h3>
          </div>
        ) : (
          filteredPOS.map((pos: PointOfSale) => (
            <div 
              key={pos.id} 
              className="group relative flex flex-col p-6 bg-card/60 hover:bg-card border border-border hover:border-primary/30 rounded-2xl transition-all duration-300 hover:shadow-2xl hover:shadow-primary/10 hover:-translate-y-1"
            >
              <div className="flex justify-between items-start mb-6">
                  <div className="flex items-center gap-4">
                     <div className={`p-3 rounded-xl border border-border/5 ${pos.is_warehouse ? 'bg-warning/10 text-warning' : 'bg-primary/10 text-primary'}`}>
                        <Store className="h-6 w-6" />
                     </div>
                     <div>
                        <h3 className="text-lg font-bold text-foreground group-hover:text-primary transition-colors">
                            {pos.name}
                        </h3>
                        <p className="text-sm text-muted-foreground font-mono">
                            {pos.code}
                        </p>
                     </div>
                  </div>
                  
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground rounded-lg">
                            <MoreVertical className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="bg-card border-border text-muted-foreground">
                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                        <DropdownMenuSeparator className="bg-border" />
                        <DropdownMenuItem 
                          onClick={() => openEditModal(pos)} 
                          className="focus:bg-primary/10 focus:text-primary cursor-pointer"
                        >
                            <Edit2 className="mr-2 h-4 w-4" /> Modifier
                        </DropdownMenuItem>
                        <DropdownMenuItem 
                          onClick={() => openDeleteModal(pos)} 
                          className="focus:bg-destructive/10 focus:text-destructive cursor-pointer text-destructive"
                        >
                            <Trash2 className="mr-2 h-4 w-4" /> Supprimer
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
              </div>

              <div className="space-y-3 mb-6">
                {pos.city && (
                    <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        <MapPin className="h-4 w-4 text-muted-foreground" />
                        {pos.address}, {pos.city}
                    </div>
                )}
                {pos.phone && (
                   <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        <Phone className="h-4 w-4 text-muted-foreground" />
                        {pos.phone}
                    </div>
                )}
                 <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        <User className="h-4 w-4 text-muted-foreground" />
                        Gérant: <span className="text-muted-foreground">{pos.manager_username || pos.manager_name || 'Non assigné'}</span>
                </div>
              </div>

               <div className="mt-auto pt-4 border-t border-border/5 flex items-center justify-between">
                    <Badge variant="outline" className={`${pos.is_active ? 'border-success/20 text-success bg-success/10' : 'border-destructive/20 text-destructive bg-destructive/10'}`}>
                        {pos.is_active ? 'Actif' : 'Inactif'}
                    </Badge>
                     {pos.is_warehouse && (
                        <Badge variant="secondary" className="bg-warning/10 text-warning border border-warning/20">
                            Entrepôt
                        </Badge>
                     )}
               </div>

                {/* Edit & Delete Action Buttons (Direct Access) */}
               <div className="absolute top-6 right-6 opacity-0 group-hover:opacity-100 transition-opacity duration-300 hidden md:flex gap-2">
                    <Button 
                      onClick={() => openEditModal(pos)}
                      variant="secondary" 
                      size="icon" 
                      className="h-8 w-8 bg-card border border-border text-primary hover:bg-primary hover:text-foreground transition-colors shadow-lg"
                      title="Modifier"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </Button>
                     <Button 
                      onClick={() => openDeleteModal(pos)}
                      variant="secondary" 
                      size="icon" 
                      className="h-8 w-8 bg-card border border-border text-destructive hover:bg-destructive hover:text-foreground transition-colors shadow-lg"
                      title="Supprimer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
               </div>
            </div>
          ))
        )}
      </div>

      </div>

      {/* Create Modal */}
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent className="bg-card border-border text-muted-foreground sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-foreground">Ajouter un Point de Vente</DialogTitle>
             <DialogDescription className="text-muted-foreground">
              Remplissez les détails du nouveau point de vente ou entrepôt.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-muted-foreground">Nom du magasin</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="bg-foreground/50 border-border text-background focus:border-primary"
                  placeholder="Ex: Boutique Kaloum"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="code" className="text-muted-foreground">Code</Label>
                <Input
                  id="code"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  className="bg-foreground/50 border-border text-background focus:border-primary"
                  placeholder="Ex: KAL-01"
                  required
                />
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="city" className="text-muted-foreground">Ville</Label>
                <Input
                  id="city"
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  className="bg-foreground/50 border-border text-background focus:border-primary"
                  placeholder="Conakry"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone" className="text-muted-foreground">Téléphone</Label>
                <Input
                  id="phone"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="bg-foreground/50 border-border text-background focus:border-primary"
                  placeholder="+224 ..."
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="address" className="text-muted-foreground">Adresse complète</Label>
              <Input
                id="address"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="bg-foreground/50 border-border text-background focus:border-primary"
                placeholder="Quartier, Rue..."
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="manager" className="text-muted-foreground">Compte Utilisateur (Facultatif)</Label>
                <select
                  id="manager"
                  aria-label="Compte utilisateur du gérant"
                  className="w-full h-10 px-3 py-2 bg-foreground/50 border border-border rounded-md text-background focus:border-primary focus:outline-none"
                  value={formData.manager || ''}
                  onChange={(e) => setFormData({ ...formData, manager: e.target.value ? parseInt(e.target.value) : null })}
                >
                  <option value="">Sélectionner un compte...</option>
                  {users.map(user => (
                    <option key={user.id} value={user.id}>{user.username}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="manager_name" className="text-muted-foreground">Ou Nom Libre</Label>
                <Input
                  id="manager_name"
                  value={formData.manager_name}
                  onChange={(e) => setFormData({ ...formData, manager_name: e.target.value })}
                  className="bg-foreground/50 border-border text-background focus:border-primary"
                  placeholder="Ex: Jean Gérant"
                />
              </div>
            </div>

             <div className="flex items-center gap-8 py-4">
                <div className="flex items-center space-x-2">
                  <Switch
                    id="is_warehouse"
                    checked={formData.is_warehouse}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_warehouse: checked })}
                  />
                  <Label htmlFor="is_warehouse" className="text-muted-foreground">Est un Entrepôt ?</Label>
                </div>
                 <div className="flex items-center space-x-2">
                  <Switch
                    id="is_active"
                    checked={formData.is_active}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                  />
                   <Label htmlFor="is_active" className="text-muted-foreground">Actif</Label>
                </div>
            </div>

            <DialogFooter className="pt-4 border-t border-border">
               <Button type="button" variant="ghost" onClick={() => setIsCreateModalOpen(false)} className="text-muted-foreground hover:text-foreground">Annuler</Button>
              <Button type="submit" className="bg-primary hover:bg-primary text-primary-foreground" disabled={createMutation.isPending}>
                {createMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Créer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      
      {/* Edit Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="bg-card border-border text-muted-foreground sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-foreground">Modifier le Point de Vente</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, true)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name" className="text-muted-foreground">Nom du magasin</Label>
                <Input
                  id="edit-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="bg-foreground/50 border-border text-background focus:border-primary"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-code" className="text-muted-foreground">Code</Label>
                 <Input
                  id="edit-code"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  className="bg-foreground/50 border-border text-background focus:border-primary"
                  required
                />
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-city" className="text-muted-foreground">Ville</Label>
                <Input
                  id="edit-city"
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  className="bg-foreground/50 border-border text-background focus:border-primary"
                />
              </div>
              <div className="space-y-2">
                 <Label htmlFor="edit-phone" className="text-muted-foreground">Téléphone</Label>
                <Input
                  id="edit-phone"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="bg-foreground/50 border-border text-background focus:border-primary"
                />
              </div>
            </div>

            <div className="space-y-2">
                <Label htmlFor="edit-address" className="text-muted-foreground">Adresse complète</Label>
                <Input
                    id="edit-address"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="bg-foreground/50 border-border text-background focus:border-primary"
                />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-manager" className="text-muted-foreground">Compte Utilisateur</Label>
                <select
                  id="edit-manager"
                  aria-label="Compte utilisateur du gérant"
                  className="w-full h-10 px-3 py-2 bg-foreground/50 border border-border rounded-md text-background focus:border-primary focus:outline-none"
                  value={formData.manager || ''}
                  onChange={(e) => setFormData({ ...formData, manager: e.target.value ? parseInt(e.target.value) : null })}
                >
                  <option value="">Aucun compte...</option>
                  {users.map(user => (
                    <option key={user.id} value={user.id}>{user.username}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-manager_name" className="text-muted-foreground">Nom Libre</Label>
                <Input
                  id="edit-manager_name"
                  value={formData.manager_name}
                  onChange={(e) => setFormData({ ...formData, manager_name: e.target.value })}
                  className="bg-foreground/50 border-border text-background focus:border-primary"
                />
              </div>
            </div>

             <div className="flex items-center gap-8 py-4">
                <div className="flex items-center space-x-2">
                  <Switch
                    id="edit-is_warehouse"
                    checked={formData.is_warehouse}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_warehouse: checked })}
                  />
                  <Label htmlFor="edit-is_warehouse" className="text-muted-foreground">Est un Entrepôt ?</Label>
                </div>
                 <div className="flex items-center space-x-2">
                  <Switch
                    id="edit-is_active"
                    checked={formData.is_active}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                  />
                   <Label htmlFor="edit-is_active" className="text-muted-foreground">Actif</Label>
                </div>
            </div>

            <DialogFooter className="pt-4 border-t border-border">
               <Button type="button" variant="ghost" onClick={() => setIsEditModalOpen(false)} className="text-muted-foreground hover:text-foreground">Annuler</Button>
              <Button type="submit" className="bg-primary hover:bg-primary text-primary-foreground" disabled={updateMutation.isPending}>
                {updateMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Mettre à jour
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={isDeleteModalOpen} onOpenChange={setIsDeleteModalOpen}>
        <DialogContent className="bg-card border-border text-muted-foreground">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-foreground">Confirmer la suppression</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Êtes-vous sûr de vouloir supprimer "{selectedPOS?.name}" ? Cette action est irréversible et pourrait affecter les stocks liés.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setIsDeleteModalOpen(false)} className="text-muted-foreground hover:text-foreground">Annuler</Button>
            <Button 
                variant="destructive" 
                onClick={() => selectedPOS && deleteMutation.mutate(selectedPOS.id)}
                disabled={deleteMutation.isPending}
                className="bg-destructive hover:bg-destructive"
            >
               {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
