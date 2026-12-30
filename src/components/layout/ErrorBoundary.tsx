import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, ChevronDown, RefreshCw, RotateCcw } from 'lucide-react';
import { BrandMark } from '@/components/layout/BrandMark';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';

export interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  componentStack: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    componentStack: null,
  };

  public static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      error,
    };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.setState({
      componentStack: errorInfo.componentStack ?? null,
    });
    console.error('[Folga ErrorBoundary]', error, errorInfo);
  }

  private handleRetry = (): void => {
    this.setState({
      hasError: false,
      error: null,
      componentStack: null,
    });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  public override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const errorMessage = this.state.error
      ? `${this.state.error.name}: ${this.state.error.message}`
      : 'Erro desconhecido ao renderizar a interface.';

    return (
      <div className="pt-safe pb-safe flex min-h-dvh flex-col items-center justify-center bg-bg px-4 py-10 text-fg">
        <div className="w-full max-w-lg">
          <div className="mb-6 flex items-center gap-2.5">
            <BrandMark />
            <div>
              <p className="text-lg leading-none font-bold tracking-tight text-fg">Folga</p>
              <p className="mt-1 text-xs text-fg-muted">Recuperação de erro</p>
            </div>
          </div>

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-danger-soft text-danger">
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                  <Badge variant="danger">Erro inesperado</Badge>
                </div>
                <CardTitle className="text-lg">Algo deu errado nesta tela</CardTitle>
                <CardDescription>
                  O Folga encontrou um problema inesperado ao exibir este conteúdo. Seus dados
                  continuam salvos — tente novamente ou recarregue a página.
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="lime" onClick={this.handleRetry}>
                  <RotateCcw className="h-4 w-4" />
                  <span>Tentar novamente</span>
                </Button>
                <Button variant="secondary" onClick={this.handleReload}>
                  <RefreshCw className="h-4 w-4" />
                  <span>Recarregar página</span>
                </Button>
              </div>

              <details className="group rounded-[10px] border border-border bg-surface-subtle/70">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-xs font-medium text-fg-muted select-none hover:text-fg">
                  <span>Detalhes técnicos do erro</span>
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                </summary>
                <div className="border-t border-border px-3 py-2.5">
                  <pre className="max-h-48 overflow-auto font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words text-danger">
                    {errorMessage}
                    {this.state.componentStack ? `\n${this.state.componentStack.trim()}` : ''}
                  </pre>
                </div>
              </details>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }
}
