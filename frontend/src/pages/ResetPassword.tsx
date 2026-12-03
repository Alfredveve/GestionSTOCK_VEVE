import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Eye, EyeOff, Loader2, LockKeyhole, ArrowRight, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';

const inputClass =
  'block w-full h-14 rounded-2xl border border-white/10 bg-white/5 px-6 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-blue-500/50 focus:bg-white/10 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all duration-300';
const labelClass = 'text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1';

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
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#0f172a] overflow-hidden selection:bg-blue-500/30">
      <div className="absolute inset-0 z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-[120px] animate-pulse"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] bg-purple-600/10 rounded-full blur-[120px] animate-pulse animate-delay-2s"></div>
      </div>

      <div className="relative z-10 w-full max-w-md px-6">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-4xl bg-blue-600/20 mb-6 border border-blue-500/20">
            {done ? (
              <CheckCircle2 className="w-10 h-10 text-green-500" strokeWidth={2.5} />
            ) : (
              <LockKeyhole className="w-10 h-10 text-blue-500" strokeWidth={2.5} />
            )}
          </div>
          <h1 className="text-4xl font-black text-white tracking-tighter mb-2 uppercase italic">
            Nouveau<span className="text-blue-500">Mot de passe</span>
          </h1>
          <p className="text-slate-400 font-medium tracking-wide">
            {done ? 'Votre mot de passe a été changé' : 'Choisissez un nouveau mot de passe'}
          </p>
        </div>

        <div className="relative bg-white/3 backdrop-blur-2xl border border-white/10 rounded-4xl p-8 md:p-10 shadow-2xl">
          {done ? (
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full h-14 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl text-sm font-black uppercase tracking-widest transition-all"
            >
              Se connecter
            </button>
          ) : (
            <form className="space-y-6" onSubmit={handleSubmit}>
              {error && (
                <div role="alert" className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm p-4 rounded-2xl font-bold">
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
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white">
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 ml-1">Au moins 8 caractères, pas uniquement des chiffres.</p>
              </div>

              <div className="space-y-2">
                <label htmlFor="confirmPassword" className={labelClass}>Confirmer le mot de passe</label>
                <input id="confirmPassword" name="confirmPassword" type="password" required
                       autoComplete="new-password" placeholder="••••••••" className={inputClass} />
              </div>

              <button type="submit" disabled={loading}
                      className="w-full h-14 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-2xl text-white text-sm font-black uppercase tracking-widest flex items-center justify-center transition-all">
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : (<><span>Enregistrer</span><ArrowRight className="w-4 h-4 ml-2" /></>)}
              </button>

              <button type="button" onClick={() => navigate('/forgot-password')}
                      className="flex items-center justify-center w-full text-[10px] font-black text-slate-500 hover:text-blue-400 uppercase tracking-widest">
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
