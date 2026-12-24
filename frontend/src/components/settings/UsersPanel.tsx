import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, UserCheck, UserX, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import settingsService from '@/services/settingsService';
import type { ManagedUser } from '@/services/settingsService';
import { useAuthStore } from '@/store/authStore';
import { getApiErrorMessage } from '@/lib/utils';

function roleLabel(u: ManagedUser) {
  if (u.is_superuser) return 'Administrateur';
  if (u.is_staff) return 'Personnel';
  return 'Utilisateur';
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString('fr-FR') : 'Jamais';
}

/**
 * Liste des comptes. Les comptes créés via « Inscription » sont inactifs :
 * un administrateur les active ici pour leur donner accès.
 */
export function UsersPanel() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore(s => s.user);
  const isAdmin = !!currentUser && (currentUser.is_superuser || currentUser.role === 'ADMIN');

  const { data: users = [], isLoading, isError, error } = useQuery({
    queryKey: ['settings-users'],
    queryFn: settingsService.getUsers,
    refetchInterval: false,
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) => settingsService.setUserActive(id, active),
    onSuccess: (user) => {
      toast.success(user.is_active ? `Compte « ${user.username} » activé` : `Compte « ${user.username} » désactivé`);
      queryClient.invalidateQueries({ queryKey: ['settings-users'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err) || 'Action impossible'),
  });

  if (isLoading) {
    return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }
  if (isError) {
    return <p role="alert" className="text-sm font-bold text-destructive">{getApiErrorMessage(error) || 'Impossible de charger les utilisateurs.'}</p>;
  }

  const pending = users.filter(u => !u.is_active).length;

  return (
    <div className="space-y-4">
      {pending > 0 && (
        <div className="flex items-center gap-3 p-4 rounded-2xl bg-warning/10 border border-warning text-warning text-sm font-bold">
          <Clock className="h-5 w-5 shrink-0" />
          {pending} compte{pending > 1 ? 's' : ''} en attente d'activation
        </div>
      )}

      <ul className="divide-y divide-border">
        {users.map(u => (
          <li key={u.id} className="flex items-center justify-between gap-4 py-4">
            <div className="min-w-0">
              <p className="font-black text-sm text-foreground truncate">
                {u.username}
                {u.id === currentUser?.id && <span className="ml-2 text-[10px] font-bold text-primary uppercase">(vous)</span>}
              </p>
              <p className="text-xs font-bold text-muted-foreground truncate">{u.email || 'Sans email'} · {roleLabel(u)}</p>
              <p className="text-[11px] text-muted-foreground">
                Inscrit le {formatDate(u.date_joined)} · Dernière connexion : {formatDate(u.last_login)}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className={`text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full ${u.is_active ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>
                {u.is_active ? 'Actif' : 'En attente'}
              </span>
              {isAdmin && u.id !== currentUser?.id && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ id: u.id, active: !u.is_active })}
                  className="rounded-xl font-bold text-xs"
                  aria-label={`${u.is_active ? 'Désactiver' : 'Activer'} ${u.username}`}
                >
                  {u.is_active ? <UserX className="h-4 w-4 mr-1" /> : <UserCheck className="h-4 w-4 mr-1" />}
                  {u.is_active ? 'Désactiver' : 'Activer'}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
