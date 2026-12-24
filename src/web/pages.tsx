import { html } from 'hono/html';
import type { Language } from '../domain/language';

export interface Message {
  readonly heading: string;
  readonly text: string;
}

export const NOT_FOUND: Record<Language, Message> = {
  es: { heading: 'Página no encontrada', text: 'La dirección que buscás no existe.' },
  en: { heading: 'Page not found', text: 'There is nothing at this address.' },
};

export const FAILED: Record<Language, Message> = {
  es: { heading: 'Algo salió mal', text: 'Probá de nuevo en un momento.' },
  en: { heading: 'Something went wrong', text: 'Please try again in a moment.' },
};

/** A whole document holding one short message. */
export function messagePage(language: Language, { heading, text }: Message) {
  return html`<!doctype html>${(
      <html lang={language}>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{`${heading} · Patricio Aumedes`}</title>
        </head>
        <body>
          <main>
            <h1>{heading}</h1>
            <p>{text}</p>
          </main>
        </body>
      </html>
    )}`;
}
