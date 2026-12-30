import { Check, Copy, Terminal } from 'lucide-react';
import { useState } from 'react';
import { BrandMark } from '@/components/layout/BrandMark';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { env } from '@/lib/env';

const ENV_TEMPLATE = `VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica`;

export function EnvSetupScreen() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(ENV_TEMPLATE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="pt-safe pb-safe flex min-h-dvh flex-col items-center justify-center bg-bg px-4 py-10 text-fg">
      <div className="w-full max-w-xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <div>
              <p className="text-lg leading-none font-bold tracking-tight">Folga</p>
              <p className="mt-1 text-xs text-fg-muted">Diagnóstico de ambiente</p>
            </div>
          </div>
          <div className="w-32">
            <ThemeToggle compact />
          </div>
        </div>

        <Card>
          <CardHeader>
            <div>
              <div className="mb-2 flex items-center gap-2">
                <Badge variant="warning">Configuração pendente</Badge>
              </div>
              <CardTitle className="text-lg">Conecte seu projeto Supabase</CardTitle>
              <CardDescription className="mt-1">
                As variáveis de ambiente obrigatórias ainda não foram preenchidas ou possuem valor
                inválido. Crie o arquivo <code className="font-mono text-fg">.env.local</code> na
                raiz do projeto para iniciar o Folga.
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-fg">Variáveis ausentes ou inválidas:</p>
              <div className="flex flex-wrap gap-2">
                {env.missingVars.map((name) => (
                  <code
                    key={name}
                    className="rounded-[10px] border border-border bg-danger-soft px-2.5 py-1 font-mono text-xs text-danger"
                  >
                    {name}
                  </code>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-[10px] border border-border bg-surface-subtle">
              <div className="flex items-center justify-between border-b border-border px-3 py-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-fg-muted">
                  <Terminal className="h-3.5 w-3.5" />
                  .env.local
                </span>
                <Button variant="ghost" size="sm" onClick={() => void handleCopy()}>
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-positive" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </Button>
              </div>
              <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-fg">
                {ENV_TEMPLATE}
              </pre>
            </div>

            <ol className="flex flex-col gap-1.5 text-xs leading-relaxed text-fg-muted">
              <li>
                1. Copie <code className="font-mono text-fg">.env.example</code> para{' '}
                <code className="font-mono text-fg">.env.local</code>.
              </li>
              <li>
                2. Preencha a URL e a chave anon pública encontradas em{' '}
                <span className="text-fg">Project Settings → API</span> no painel do Supabase.
              </li>
              <li>
                3. Reinicie o servidor de desenvolvimento com{' '}
                <code className="font-mono text-fg">npm run dev</code>.
              </li>
            </ol>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
