import * as Tabs from '@radix-ui/react-tabs';
import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { BrandMark } from '@/components/layout/BrandMark';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useAuth } from '@/providers/AuthProvider';
import { cn } from '@/lib/cn';

type AuthTab = 'login' | 'signup';

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function AuthPage() {
  const { user, loading, signIn, signUp } = useAuth();
  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  const handleTabChange = (next: string) => {
    if (next === 'login' || next === 'signup') {
      setTab(next);
      setErrorMessage(null);
      setSuccessMessage(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!isValidEmail(email)) {
      setErrorMessage('Informe um endereço de e-mail válido.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    if (tab === 'signup' && password !== confirmPassword) {
      setErrorMessage('As senhas digitadas não coincidem.');
      return;
    }

    setSubmitting(true);

    if (tab === 'login') {
      const result = await signIn(email, password);
      if (result.error) {
        setErrorMessage(result.error);
      }
    } else {
      const result = await signUp(email, password);
      if (result.error) {
        setErrorMessage(result.error);
      } else if (result.needsEmailConfirmation) {
        setSuccessMessage(
          'Conta criada! Enviamos um link de confirmação para o seu e-mail antes do primeiro acesso.',
        );
        setPassword('');
        setConfirmPassword('');
      }
    }

    setSubmitting(false);
  };

  return (
    <div className="pt-safe pb-safe flex min-h-dvh flex-col justify-center bg-bg px-4 py-8 text-fg">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-9 w-9" />
            <div>
              <h1 className="text-xl leading-none font-bold tracking-tight text-fg">Folga</h1>
              <p className="mt-1 text-xs text-fg-muted">Finanças pessoais sem ruído</p>
            </div>
          </div>
          <div className="w-32">
            <ThemeToggle compact />
          </div>
        </div>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="text-lg">
                {tab === 'login' ? 'Acesse sua conta' : 'Crie sua conta'}
              </CardTitle>
              <CardDescription className="mt-1">
                Seus dados ficam protegidos na sua própria conta do Supabase.
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent>
            <Tabs.Root value={tab} onValueChange={handleTabChange}>
              <Tabs.List
                aria-label="Autenticação"
                className="mb-5 grid grid-cols-2 gap-1 rounded-[10px] border border-border bg-surface-subtle p-1"
              >
                <Tabs.Trigger
                  value="login"
                  className={cn(
                    'cursor-pointer rounded-[8px] border border-transparent py-2 text-xs font-medium text-fg-muted transition focus-visible:outline-2 focus-visible:outline-brand data-[state=active]:border-border data-[state=active]:bg-surface data-[state=active]:text-fg',
                  )}
                >
                  Entrar
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="signup"
                  className={cn(
                    'cursor-pointer rounded-[8px] border border-transparent py-2 text-xs font-medium text-fg-muted transition focus-visible:outline-2 focus-visible:outline-brand data-[state=active]:border-border data-[state=active]:bg-surface data-[state=active]:text-fg',
                  )}
                >
                  Criar conta
                </Tabs.Trigger>
              </Tabs.List>

              <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-3.5">
                <Input
                  label="E-mail"
                  type="email"
                  autoComplete="email"
                  placeholder="voce@exemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                  required
                />

                <Input
                  label="Senha"
                  type="password"
                  autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                  placeholder="Mínimo de 6 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  required
                />

                {tab === 'signup' ? (
                  <Input
                    label="Confirmar senha"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Repita sua senha"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={submitting}
                    required
                  />
                ) : null}

                {errorMessage ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[10px] bg-danger-soft p-3 text-xs text-danger"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                ) : null}

                {successMessage ? (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-[10px] bg-positive-soft p-3 text-xs text-positive"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{successMessage}</span>
                  </div>
                ) : null}

                <Button
                  type="submit"
                  variant="lime"
                  size="lg"
                  className="mt-1 w-full"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{tab === 'login' ? 'Entrando...' : 'Criando conta...'}</span>
                    </>
                  ) : (
                    <span>{tab === 'login' ? 'Entrar' : 'Criar conta'}</span>
                  )}
                </Button>
              </form>
            </Tabs.Root>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
