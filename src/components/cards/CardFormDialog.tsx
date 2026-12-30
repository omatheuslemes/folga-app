import { AlertTriangle, Archive, ArchiveRestore, Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import {
  useArchiveCard,
  useCardFutureInstallmentsCount,
  useCreateCard,
  useUpdateCard,
} from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import type { TableRow } from '@/types/database';

const CARD_COLOR_SWATCHES = [
  { hex: '#163300', label: 'Pinho' },
  { hex: '#7C3AED', label: 'Violeta' },
  { hex: '#EA580C', label: 'Laranja' },
  { hex: '#0F766E', label: 'Petróleo' },
  { hex: '#1D4ED8', label: 'Azul' },
  { hex: '#BE123C', label: 'Carmim' },
  { hex: '#A16207', label: 'Ouro' },
  { hex: '#334155', label: 'Grafite' },
] as const;

const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export interface CardFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card: TableRow<'cards'> | null;
}

export function CardFormDialog({ open, onOpenChange, card }: CardFormDialogProps) {
  const { showToast } = useToast();
  const createCard = useCreateCard();
  const updateCard = useUpdateCard();
  const archiveCard = useArchiveCard();

  const isEditing = card !== null;
  const futureCountQuery = useCardFutureInstallmentsCount(open && card ? card.id : null);
  const futureCount = futureCountQuery.data ?? 0;

  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(CARD_COLOR_SWATCHES[0].hex);
  const [hexInput, setHexInput] = useState<string>(CARD_COLOR_SWATCHES[0].hex);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const initialColor = card?.color ?? CARD_COLOR_SWATCHES[0].hex;
    setName(card?.name ?? '');
    setColor(initialColor);
    setHexInput(initialColor.toUpperCase());
    setError(null);
  }, [card, open]);

  const isBusy = createCard.isPending || updateCard.isPending || archiveCard.isPending;

  const handleSelectSwatch = (hex: string) => {
    setColor(hex);
    setHexInput(hex.toUpperCase());
    if (error) setError(null);
  };

  const handleHexChange = (raw: string) => {
    const normalized = raw.startsWith('#') ? raw : `#${raw}`;
    setHexInput(normalized.toUpperCase());
    if (HEX_COLOR_PATTERN.test(normalized)) {
      setColor(normalized.toUpperCase());
      if (error) setError(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      setError('Informe o nome do cartão.');
      return;
    }

    if (!HEX_COLOR_PATTERN.test(hexInput)) {
      setError('Use uma cor hexadecimal válida (ex.: #163300).');
      return;
    }

    const finalColor = hexInput.toUpperCase();

    try {
      if (card) {
        await updateCard.mutateAsync({
          id: card.id,
          name: trimmedName,
          color: finalColor,
        });
        showToast({
          title: 'Cartão atualizado',
          description: trimmedName,
          variant: 'success',
        });
      } else {
        await createCard.mutateAsync({
          name: trimmedName,
          color: finalColor,
        });
        showToast({
          title: 'Cartão criado',
          description: trimmedName,
          variant: 'success',
        });
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o cartão.');
    }
  };

  const handleToggleArchive = async () => {
    if (!card) return;
    setError(null);
    const nextArchived = !card.is_archived;

    try {
      await archiveCard.mutateAsync({
        id: card.id,
        isArchived: nextArchived,
      });
      showToast({
        title: nextArchived ? 'Cartão arquivado' : 'Cartão reativado',
        description: card.name,
        variant: 'info',
      });
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível atualizar o status do cartão.',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="card-form-description"
        className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-md md:p-0 md:pb-0"
      >
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          <div className="shrink-0 touch-none select-none px-5 pb-3 md:px-6 md:pt-5">
            <DialogHeader className="mb-1 pr-9">
              <DialogTitle>{isEditing ? 'Editar cartão' : 'Novo cartão'}</DialogTitle>
              <DialogDescription id="card-form-description" className="text-xs">
                Defina o nome e a cor de identificação usada nas faturas e no extrato.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll px-5 pb-4 md:px-6">
            <div className="flex min-w-0 max-w-full flex-col gap-4">
              <div
                className="flex items-center gap-3 rounded-2xl border border-border bg-bg p-3.5"
                aria-hidden="true"
              >
                <span
                  className="h-10 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: HEX_COLOR_PATTERN.test(hexInput) ? hexInput : color }}
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-fg">
                    {name.trim() || 'Prévia do cartão'}
                  </p>
                  <p className="font-money text-[11px] text-fg-muted">
                    {HEX_COLOR_PATTERN.test(hexInput) ? hexInput.toUpperCase() : color}
                  </p>
                </div>
              </div>

              <Input
                label="Nome do cartão"
                placeholder="Ex.: Nubank, Itaú, Inter"
                maxLength={40}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
              />

              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-fg">Cor do banco</span>
                <div className="flex flex-wrap gap-2">
                  {CARD_COLOR_SWATCHES.map((swatch) => {
                    const active = color.toUpperCase() === swatch.hex.toUpperCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        aria-label={`Cor ${swatch.label}`}
                        aria-pressed={active}
                        onClick={() => handleSelectSwatch(swatch.hex)}
                        className={cn(
                          'h-8 w-8 cursor-pointer rounded-full border-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                          active ? 'scale-105 border-fg' : 'border-transparent hover:scale-105',
                        )}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>
                <Input
                  label="Cor hexadecimal (opcional)"
                  placeholder="#163300"
                  maxLength={7}
                  className="font-money"
                  value={hexInput}
                  onChange={(e) => handleHexChange(e.target.value)}
                />
              </div>

              {card && !card.is_archived && futureCount > 0 ? (
                <div
                  role="note"
                  className="flex items-start gap-2 rounded-[10px] border border-warning/30 bg-warning-soft px-3 py-2.5 text-xs text-warning"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p className="leading-relaxed">
                    Este cartão possui <strong className="font-money">{futureCount}</strong>{' '}
                    {futureCount === 1 ? 'parcela' : 'parcelas'} em meses futuros. Arquivar apenas
                    oculta o cartão para novas compras e não apaga parcelas já lançadas.
                  </p>
                </div>
              ) : null}

              {error ? (
                <p role="alert" className="rounded-[10px] bg-danger-soft px-3 py-2 text-xs text-danger">
                  {error}
                </p>
              ) : null}
            </div>
          </div>

          <div className="shrink-0 touch-none select-none flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-4">
            {card ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={() => void handleToggleArchive()}
                className="px-2 text-fg-muted hover:text-fg"
              >
                {card.is_archived ? (
                  <>
                    <ArchiveRestore className="h-3.5 w-3.5" />
                    <span>Desarquivar</span>
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5" />
                    <span>Arquivar cartão</span>
                  </>
                )}
              </Button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Button variant="secondary" disabled={isBusy} onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="lime" disabled={isBusy}>
                {createCard.isPending || updateCard.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Salvando...</span>
                  </>
                ) : (
                  <span>{isEditing ? 'Salvar cartão' : 'Criar cartão'}</span>
                )}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
