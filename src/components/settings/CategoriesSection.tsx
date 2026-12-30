import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Tags,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import {
  useAllCategories,
  useArchiveCategory,
  useCreateCategory,
  useUpdateCategory,
} from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import { CATEGORY_ICON_OPTIONS, getCategoryIcon } from '@/lib/icons';
import type { CategoryKind, TableRow } from '@/types/database';

const CATEGORY_COLOR_SWATCHES = [
  { hex: '#163300', label: 'Pinho' },
  { hex: '#166534', label: 'Verde' },
  { hex: '#0F766E', label: 'Petróleo' },
  { hex: '#1D4ED8', label: 'Azul' },
  { hex: '#7C3AED', label: 'Violeta' },
  { hex: '#EA580C', label: 'Laranja' },
  { hex: '#BE123C', label: 'Carmim' },
  { hex: '#64748B', label: 'Ardósia' },
] as const;

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

const KIND_OPTIONS: ReadonlyArray<{ value: CategoryKind; label: string }> = [
  { value: 'expense', label: 'Despesa' },
  { value: 'income', label: 'Entrada' },
  { value: 'both', label: 'Ambas' },
];

interface CategoryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: TableRow<'categories'> | null;
}

function CategoryFormDialog({ open, onOpenChange, category }: CategoryFormDialogProps) {
  const { showToast } = useToast();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const archiveCategory = useArchiveCategory();

  const isEditing = category !== null;

  const [name, setName] = useState('');
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [color, setColor] = useState<string>(CATEGORY_COLOR_SWATCHES[0].hex);
  const [hexInput, setHexInput] = useState<string>(CATEGORY_COLOR_SWATCHES[0].hex);
  const [icon, setIcon] = useState<string>('tag');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const initialColor = category?.color ?? CATEGORY_COLOR_SWATCHES[0].hex;
    setName(category?.name ?? '');
    setKind(category?.kind ?? 'expense');
    setColor(initialColor);
    setHexInput(initialColor.toUpperCase());
    setIcon(category?.icon ?? 'tag');
    setError(null);
  }, [category, open]);

  const isBusy =
    createCategory.isPending || updateCategory.isPending || archiveCategory.isPending;

  const PreviewIcon = getCategoryIcon(icon);
  const previewColor = HEX_COLOR_REGEX.test(hexInput) ? hexInput.toUpperCase() : color;

  const handleSelectSwatch = (hex: string) => {
    setColor(hex);
    setHexInput(hex.toUpperCase());
    if (error) setError(null);
  };

  const handleHexChange = (raw: string) => {
    const normalized = raw.startsWith('#') ? raw : `#${raw}`;
    setHexInput(normalized.toUpperCase());
    if (HEX_COLOR_REGEX.test(normalized)) {
      setColor(normalized.toUpperCase());
      if (error) setError(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length === 0 || trimmedName.length > 40) {
      setError('O nome deve ter entre 1 e 40 caracteres.');
      return;
    }

    if (!HEX_COLOR_REGEX.test(hexInput)) {
      setError('Use uma cor hexadecimal válida (ex.: #163300).');
      return;
    }

    const finalColor = hexInput.toUpperCase();

    try {
      if (category) {
        await updateCategory.mutateAsync({
          id: category.id,
          name: trimmedName,
          kind,
          icon,
          color: finalColor,
        });
        showToast({
          title: 'Categoria atualizada',
          description: trimmedName,
          variant: 'success',
        });
      } else {
        await createCategory.mutateAsync({
          name: trimmedName,
          kind,
          icon,
          color: finalColor,
        });
        showToast({
          title: 'Categoria criada',
          description: trimmedName,
          variant: 'success',
        });
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a categoria.');
    }
  };

  const handleToggleArchive = async () => {
    if (!category) return;
    setError(null);
    const nextArchived = !category.is_archived;

    try {
      await archiveCategory.mutateAsync({
        id: category.id,
        isArchived: nextArchived,
      });
      showToast({
        title: nextArchived ? 'Categoria arquivada' : 'Categoria reativada',
        description: category.name,
        variant: 'info',
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar a categoria.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="category-form-desc"
        className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-lg md:p-0 md:pb-0"
      >
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          <div className="shrink-0 touch-none select-none px-5 pb-3 md:px-6 md:pt-5">
            <DialogHeader className="mb-1 pr-9">
              <DialogTitle>{isEditing ? 'Editar categoria' : 'Nova categoria'}</DialogTitle>
              <DialogDescription id="category-form-desc" className="text-xs">
                Escolha nome, tipo, cor e ícone para organizar seus lançamentos.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll px-5 pb-4 md:px-6">
            <div className="flex min-w-0 max-w-full flex-col gap-4">
              {/* Prévia */}
              <div className="flex items-center gap-3 rounded-2xl border border-border bg-bg p-3.5">
                <span
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-surface"
                  style={{ color: previewColor }}
                >
                  <PreviewIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-fg">
                    {name.trim() || 'Prévia da categoria'}
                  </p>
                  <p className="text-[11px] text-fg-muted">
                    {KIND_OPTIONS.find((opt) => opt.value === kind)?.label ?? 'Despesa'} ·{' '}
                    <span className="font-money">{previewColor}</span>
                  </p>
                </div>
              </div>

              <Input
                label="Nome"
                placeholder="Ex.: Mercado, Assinaturas, Freelance"
                maxLength={40}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
              />

              {/* Tipo */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-fg">Tipo</span>
                <div className="grid grid-cols-3 gap-1 rounded-[10px] border border-border bg-surface-subtle p-1">
                  {KIND_OPTIONS.map((opt) => {
                    const active = kind === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setKind(opt.value);
                          if (error) setError(null);
                        }}
                        className={cn(
                          'cursor-pointer rounded-[8px] border py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                          active
                            ? 'border-border bg-surface text-fg'
                            : 'border-transparent text-fg-muted hover:text-fg',
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cor */}
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-fg">Cor</span>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_COLOR_SWATCHES.map((swatch) => {
                    const active = previewColor === swatch.hex.toUpperCase();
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

              {/* Ícone */}
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-fg">Ícone</span>
                <div className="grid min-w-0 max-w-full grid-cols-6 gap-1.5 sm:grid-cols-8">
                  {CATEGORY_ICON_OPTIONS.map((option) => {
                    const IconComp = option.Icon;
                    const active = icon === option.name;
                    return (
                      <button
                        key={option.name}
                        type="button"
                        title={option.label}
                        aria-label={option.label}
                        aria-pressed={active}
                        onClick={() => setIcon(option.name)}
                        className={cn(
                          'inline-flex h-10 cursor-pointer items-center justify-center rounded-[10px] border transition focus-visible:outline-2 focus-visible:outline-brand',
                          active
                            ? 'border-brand bg-surface-subtle text-fg'
                            : 'border-border bg-bg text-fg-muted hover:text-fg',
                        )}
                        style={active ? { color: previewColor } : undefined}
                      >
                        <IconComp className="h-4 w-4" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {category && !category.is_archived ? (
                <p className="rounded-[10px] bg-surface-subtle px-3 py-2 text-[11px] leading-relaxed text-fg-muted">
                  Arquivar oculta dos novos lançamentos, mas mantém o histórico.
                </p>
              ) : null}

              {error ? (
                <p role="alert" className="rounded-[10px] bg-danger-soft px-3 py-2 text-xs text-danger">
                  {error}
                </p>
              ) : null}
            </div>
          </div>

          <div className="shrink-0 touch-none select-none flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-4">
            {category ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={() => void handleToggleArchive()}
                className="px-2 text-fg-muted hover:text-fg"
              >
                {category.is_archived ? (
                  <>
                    <ArchiveRestore className="h-3.5 w-3.5" />
                    <span>Reativar</span>
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5" />
                    <span>Arquivar</span>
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
                {createCategory.isPending || updateCategory.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Salvando...</span>
                  </>
                ) : (
                  <span>{isEditing ? 'Salvar categoria' : 'Criar categoria'}</span>
                )}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface CategoryGroupProps {
  title: string;
  items: TableRow<'categories'>[];
  onEdit: (cat: TableRow<'categories'>) => void;
}

function CategoryGroup({ title, items, onEdit }: CategoryGroupProps) {
  if (items.length === 0) return null;

  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="text-xs font-semibold tracking-wide text-fg-muted uppercase">
        {title} ({items.length})
      </h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((cat) => {
          const Icon = getCategoryIcon(cat.icon);
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onEdit(cat)}
              className={cn(
                'flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-3.5 py-3 text-left transition hover:border-fg-muted/35 focus-visible:outline-2 focus-visible:outline-brand',
                cat.is_archived && 'opacity-70',
              )}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-subtle"
                  style={{ color: cat.color }}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-medium text-fg">{cat.name}</p>
                    {cat.is_archived ? <Badge variant="neutral">Arquivada</Badge> : null}
                  </div>
                  <p className="text-[11px] text-fg-muted">
                    {cat.kind === 'both'
                      ? 'Despesa e entrada'
                      : cat.kind === 'income'
                        ? 'Entrada'
                        : 'Despesa'}
                  </p>
                </div>
              </div>
              <Pencil className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function CategoriesSection() {
  const categoriesQuery = useAllCategories();
  const [showArchived, setShowArchived] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<TableRow<'categories'> | null>(null);

  const allCategories = categoriesQuery.data ?? [];
  const visibleCategories = useMemo(
    () => (showArchived ? allCategories : allCategories.filter((cat) => !cat.is_archived)),
    [allCategories, showArchived],
  );

  const archivedCount = useMemo(
    () => allCategories.filter((cat) => cat.is_archived).length,
    [allCategories],
  );

  const { expenseItems, incomeItems, bothItems } = useMemo(() => {
    const expense: TableRow<'categories'>[] = [];
    const income: TableRow<'categories'>[] = [];
    const both: TableRow<'categories'>[] = [];

    for (const cat of visibleCategories) {
      if (cat.kind === 'expense') expense.push(cat);
      else if (cat.kind === 'income') income.push(cat);
      else both.push(cat);
    }

    return { expenseItems: expense, incomeItems: income, bothItems: both };
  }, [visibleCategories]);

  const handleCreate = () => {
    setEditingCategory(null);
    setDialogOpen(true);
  };

  const handleEdit = (cat: TableRow<'categories'>) => {
    setEditingCategory(cat);
    setDialogOpen(true);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-fg">Categorias</h2>
          <p className="text-xs text-fg-muted">
            Arquivar oculta dos novos lançamentos, mas mantém todo o histórico.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {archivedCount > 0 ? (
            <button
              type="button"
              aria-pressed={showArchived}
              onClick={() => setShowArchived((prev) => !prev)}
              className={cn(
                'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] border px-3 text-xs font-medium transition',
                showArchived
                  ? 'border-brand bg-surface-subtle text-fg'
                  : 'border-border bg-surface text-fg-muted hover:text-fg',
              )}
            >
              <span>Mostrar arquivadas ({archivedCount})</span>
            </button>
          ) : null}
          <Button variant="lime" size="sm" onClick={handleCreate}>
            <Plus className="h-3.5 w-3.5" />
            <span>Nova categoria</span>
          </Button>
        </div>
      </div>

      {categoriesQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div key={idx} className="h-16 animate-pulse rounded-2xl border border-border bg-surface" />
          ))}
        </div>
      ) : categoriesQuery.isError ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-4 py-10 text-center">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-danger-soft text-danger">
              <AlertCircle className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-fg">
              Não foi possível carregar as categorias
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => void categoriesQuery.refetch()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Tentar novamente</span>
            </Button>
          </CardContent>
        </Card>
      ) : visibleCategories.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted">
              <Tags className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-fg">Nenhuma categoria visível</p>
            <p className="mt-1 max-w-sm text-xs text-fg-muted">
              Crie categorias personalizadas para acompanhar melhor seus gastos e entradas.
            </p>
            <Button variant="lime" size="sm" className="mt-4" onClick={handleCreate}>
              <Plus className="h-3.5 w-3.5" />
              <span>Nova categoria</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          <CategoryGroup title="Despesas" items={expenseItems} onEdit={handleEdit} />
          <CategoryGroup title="Entradas" items={incomeItems} onEdit={handleEdit} />
          <CategoryGroup title="Ambas" items={bothItems} onEdit={handleEdit} />
        </div>
      )}

      <CategoryFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        category={editingCategory}
      />
    </div>
  );
}
