import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, KeyRound, ArrowRight, ArrowLeft, MailCheck } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';

export function ForgotPassword() {
  const navigate = useNavigate();
  const { resetPassword } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const form = e.target as HTMLFormElement;
    const identifier = form.identifier.value;

    try {
      await resetPassword(identifier);
      setSubmitted(true);
      toast.success('Demande envoyée.');
    } catch (err: unknown) {
      setError(getApiErrorMessage(err) || 'Une erreur est survenue. Veuillez réessayer.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-card overflow-hidden selection:bg-primary/30">
      {/* Background Animated Blobs */}
      <div className="absolute inset-0 z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-primary/10 rounded-full blur-[120px] animate-pulse"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] bg-primary/10 rounded-full blur-[120px] animate-pulse animate-delay-2s"></div>
      </div>

      <div className="relative z-10 w-full max-w-md px-6">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-4xl bg-primary/20 mb-6 border border-primary/20 relative group">
            <div className="absolute inset-0 bg-primary opacity-20 blur-xl rounded-full group-hover:opacity-40 transition-opacity duration-500"></div>
            {submitted ? (
              <MailCheck className="w-10 h-10 text-success relative z-10" strokeWidth={2.5} />
            ) : (
              <KeyRound className="w-10 h-10 text-primary relative z-10" strokeWidth={2.5} />
            )}
          </div>
          <h1 className="text-4xl font-black text-foreground tracking-tighter mb-2 uppercase italic">
            Récupération<span className="text-primary">Accès</span>
          </h1>
          <p className="text-muted-foreground font-medium tracking-wide">
            {submitted ? 'Demande envoyée avec succès' : 'Retrouvez l\'accès à votre compte'}
          </p>
        </div>

        <div className="group relative">
          <div className="absolute -inset-1 bg-linear-to-r from-primary to-primary rounded-4xl blur opacity-25 group-hover:opacity-40 transition duration-1000 group-hover:duration-200"></div>
          
          <div className="relative bg-muted/50 backdrop-blur-2xl border border-border rounded-4xl p-8 md:p-10 shadow-2xl text-center">
            {!submitted ? (
              <form className="space-y-6" onSubmit={handleSubmit}>
                <p className="text-sm text-muted-foreground leading-relaxed italic">
                  Entrez votre <strong>email</strong> ou votre <strong>nom d'utilisateur</strong> pour recevoir un lien de réinitialisation.
                </p>

                {error && (
                  <div className="bg-destructive/10 border border-destructive/20 text-destructive text-sm p-4 rounded-2xl font-bold">
                    {error}
                  </div>
                )}
                
                <div className="space-y-4 text-left">
                  <div className="space-y-2">
                    <label htmlFor="identifier" className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] ml-1">
                      Email ou nom d'utilisateur
                    </label>
                    <input
                      id="identifier"
                      name="identifier"
                      type="text"
                      required
                      placeholder="votre@email.com ou identifiant"
                      className="block w-full h-14 rounded-2xl border border-border bg-muted/50 px-6 text-sm font-semibold text-foreground placeholder:text-muted-foreground focus:border-primary/50 focus:bg-muted focus:outline-none focus:ring-4 focus:ring-primary/10 transition-all duration-300"
                    />
                  </div>
                </div>

                <div className="pt-2 space-y-4">
                  <button
                    type="submit"
                    disabled={loading}
                    className="relative group/btn w-full h-14 bg-primary hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed rounded-2xl transition-all duration-300 active:scale-[0.98] overflow-hidden shadow-lg shadow-primary/20"
                  >
                    <div className="absolute inset-0 bg-linear-to-r from-primary/20 to-transparent opacity-0 group-hover/btn:opacity-100 transition-opacity"></div>
                    <div className="relative flex items-center justify-center text-foreground text-sm font-black uppercase tracking-widest">
                      {loading ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <>
                          <span>Recevoir le lien</span>
                          <ArrowRight className="w-4 h-4 ml-2 group-hover/btn:translate-x-1 transition-transform" />
                        </>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="flex items-center justify-center w-full text-[10px] font-black text-muted-foreground hover:text-primary uppercase tracking-widest transition-colors"
                  >
                    <ArrowLeft className="w-3 h-3 mr-2" />
                    Retour à la connexion
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-6">
                <div className="p-4 bg-success/10 border border-success/20 rounded-2xl text-success text-sm font-medium">
                  Si un compte actif correspond à cet identifiant, un email contenant un lien de réinitialisation vient d'être envoyé. Pensez à vérifier vos courriers indésirables.
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="relative group/btn w-full h-14 bg-muted hover:bg-muted text-foreground rounded-2xl transition-all duration-300 active:scale-[0.98] text-sm font-black uppercase tracking-widest border border-border"
                >
                  Retourner à la page de connexion
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
