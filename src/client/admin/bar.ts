/**
 * The bar of the editor: how saving stands, said as it changes; Save and Undo quiet while there
 * is nothing to save; and Undo, which asks once and opens what is stored again.
 */
import { WORDS } from '../../admin/words';
import type { Forms } from './unsaved';

export function liveBar(forms: Forms): void {
  const form = document.querySelector<HTMLFormElement>('[data-editor-form]');
  const bar = document.querySelector<HTMLElement>('[data-bar]');
  const state = bar?.querySelector<HTMLElement>('.state');
  const save = bar?.querySelector<HTMLButtonElement>('[data-save]');
  const undo = bar?.querySelector<HTMLAnchorElement>('[data-undo]');
  if (!form || !bar || !state || !save || !undo) return;
  const savesToo = form.querySelector<HTMLElement>('[data-saves-too]');
  const narrow = window.matchMedia('(width < 1024px)');
  const words = WORDS.editor;

  const show = () => {
    const unsaved = forms.unsaved(form);
    const long = bar.hasAttribute('data-published') ? words.unsaved : words.unsavedDraft;
    const said = unsaved ? (narrow.matches ? words.unsavedShort : long) : words.saved;
    // Said again only when it changes, so that a screen reader is not told it at every step.
    if (state.textContent !== said) state.textContent = said;
    state.dataset.state = unsaved ? 'unsaved' : 'saved';
    save.disabled = !unsaved;
    if (savesToo) savesToo.hidden = !unsaved;
    bar.toggleAttribute('data-changed', unsaved);
    if (unsaved) undo.removeAttribute('aria-disabled');
    else undo.setAttribute('aria-disabled', 'true');
  };

  undo.addEventListener('click', (event) => {
    event.preventDefault();
    if (!forms.unsaved(form) || !window.confirm(words.undoAsk)) return;
    forms.letGo();
    const address = new URL(undo.href);
    // An address of its own, so that it is asked for anew even from where only the part differs.
    address.searchParams.set('undone', String(Date.now()));
    address.hash = location.hash;
    location.replace(address);
  });
  forms.onChange(show);
  narrow.addEventListener('change', show);
  show();
}
