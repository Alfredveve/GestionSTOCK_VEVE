import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Eye, EyeOff, Loader2, LockKeyhole, ArrowRight, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';

const inputClass =
  'block w-full h-14 rounded-2xl border border-border bg-muted/50 px-6 text-sm font-semibold text-foreground placeholder:text-muted-foreground focus:border-primary/50 focus:bg-muted focus:outline-none focus:ring-4 focus:ring-primary/10 transition-all duration-300';
const labelClass = 'text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] ml-1';

/** Page ouverte depuis le lien reçu par email : choix d'un nouveau mot de passe. */
export function ResetPassword() {
  const navigate = useNavigate();
  const { uid = '', token = '' } = useParams();
  const { confirmResetPassword, logout } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const password = (form.elements.namedItem('password') as HTMLInputElement).value;
    const confirm = (form.elements.namedItem('confirmPassword') as HTMLInputElement).value;
    setError('');
    if (password !== confirm) {
      setError('Les mots de passe ne correspondent pas.');
      return;
    }
    setLoading(true);
    try {
      await confirmResetPassword(uid, token, password);
      logout(); // toute ancienne session sur ce navigateur doit se reconnecter
      setDone(true);
      toast.success('Mot de passe réinitialisé.');
    } catch (err: unknown) {
      setError(getApiErrorMessage(err) || 'Une erreur est survenue. Veuillez réessayer.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-card overflow-hidden selection:bg-primary/30">
      <div className="absolute inset-0 z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-primary/10 rounded-full blur-[120px] animate-pulse"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] bg-primary/10 rounded-full blur-[120px] animate-pulse animate-delay-2s"></div>
      </div>

      <div className="relative z-10 w-full max-w-md px-6">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-4xl bg-primary/20 mb-6 border border-primary/20">
            {done ? (
              <CheckCircle2 className="w-10 h-10 text-success" strokeWidth={2.5} />
            ) : (
              <LockKeyhole className="w-10 h-10 text-primary" strokeWidth={2.5} />
            )}
          </div>
          <h1 className="text-4xl font-black text-foreground tracking-tighter mb-2 uppercase italic">
            Nouveau<span className="text-primary">Mot de passe</span>
          </h1>
          <p className="text-muted-foreground font-medium tracking-wide">
            {done ? 'Votre mot de passe a été changé' : 'Choisissez un nouveau mot de passe'}
          </p>
        </div>

        <div className="relative bg-muted/50 backdrop-blur-2xl border border-border rounded-4xl p-8 md:p-10 shadow-2xl">
          {done ? (
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full h-14 bg-primary hover:bg-primary text-primary-foreground rounded-2xl text-sm font-black uppercase tracking-widest transition-all"
            >
              Se connecter
            </button>
          ) : (
            <form className="space-y-6" onSubmit={handleSubmit}>
              {error && (
                <div role="alert" className="bg-destructive/10 border border-destructive/20 text-destructive text-sm p-4 rounded-2xl font-bold">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <label htmlFor="password" className={labelClass}>Nouveau mot de passe</label>
                <div className="relative">
                  <input id="password" name="password" type={showPassword ? 'text' : 'password'} required
                         autoComplete="new-password" placeholder="••••••••" className={`${inputClass} pr-14`} />
                  <button type="button" onClick={() => setShowPassword(v => !v)}
                          aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground ml-1">Au moins 8 caractères, pas uniquement des chiffres.</p>
              </div>

              <div className="space-y-2">
                <label htmlFor="confirmPassword" className={labelClass}>Confirmer le mot de passe</label>
                <input id="confirmPassword" name="confirmPassword" type="password" required
                       autoComplete="new-password" placeholder="••••••••" className={inputClass} />
              </div>

              <button type="submit" disabled={loading}
                      className="w-full h-14 bg-primary hover:bg-primary disabled:opacity-50 rounded-2xl text-primary-foreground text-sm font-black uppercase tracking-widest flex items-center justify-center transition-all">
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : (<><span>Enregistrer</span><ArrowRight className="w-4 h-4 ml-2" /></>)}
              </button>

              <button type="button" onClick={() => navigate('/forgot-password')}
                      className="flex items-center justify-center w-full text-[10px] font-black text-muted-foreground hover:text-primary uppercase tracking-widest">
                <ArrowLeft className="w-3 h-3 mr-2" />
                Demander un nouveau lien
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
