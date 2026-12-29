/**
 * What is remembered of a series while its editor is worked on: the part, and the page and screen
 * of the preview. It is kept for the tab of the browser alone, and may not be there at all.
 */
export function memoryOf(form: HTMLFormElement) {
  const key = (name: string) => `${form.getAttribute('action')?.split('#')[0] ?? ''} ${name}`;
  return {
    read(name: string): string | null {
      try {
        return sessionStorage.getItem(key(name));
      } catch {
        return null;
      }
    },
    write(name: string, value: string): void {
      try {
        sessionStorage.setItem(key(name), value);
      } catch {
        // A browser that keeps nothing: the editor opens as it first does.
      }
    },
  };
}
