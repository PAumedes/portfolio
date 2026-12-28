/**
 * The magazine is asked for on an editorial alone. Out of sight it is still in its form, so what
 * it holds is saved as it was. One that was refused stays in sight, with its reason.
 */
export function magazineField(): void {
  const field = document.querySelector<HTMLElement>('[data-magazine]');
  const category = field?.closest('form')?.querySelector<HTMLSelectElement>('[name="category"]');
  if (!field || !category) return;
  const show = () => {
    field.hidden = category.value !== 'editorial' && !field.querySelector('[aria-invalid]');
  };
  category.addEventListener('change', show);
  show();
}
