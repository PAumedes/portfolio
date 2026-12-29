/**
 * The magazine is asked for on an editorial alone. Out of sight it is still in its form, so what
 * it holds is saved as it was. One that was refused stays in sight, with its reason.
 */
export function magazineField(): void {
  const field = document.querySelector<HTMLElement>('[data-magazine]');
  const form = field?.closest('form');
  if (!field || !form?.querySelector('[name="category"]')) return;
  const show = () => {
    const chosen = form.querySelector<HTMLInputElement>('[name="category"]:checked');
    field.hidden = chosen?.value !== 'editorial' && !field.querySelector('[aria-invalid]');
  };
  form.addEventListener('change', show);
  show();
}
