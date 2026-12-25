/**
 * A form that makes something new is sent once: a second tap would make a second one. The
 * button comes back when the page is shown again, as the back button does from memory.
 */
export function sendOnce(): void {
  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-once]')) {
    const buttons = form.querySelectorAll<HTMLButtonElement>('button');
    const able = (yes: boolean) => {
      for (const button of buttons) button.disabled = !yes;
    };
    form.addEventListener('submit', () => {
      able(false);
    });
    window.addEventListener('pageshow', () => {
      able(true);
    });
  }
}
