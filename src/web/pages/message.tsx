import { localisedPath } from '../../domain/language';
import { htmlDocument, pageTitle } from '../document';
import type { View } from '../view';
import { NAME, type Message } from '../words';

/** One short message. It asks nothing of the database, so it can report that it is down. */
export function messagePage(view: View, { heading, text }: Message) {
  return htmlDocument(
    view,
    { title: pageTitle(heading), className: 'message' },
    <>
      <header class="site-header">
        <a class="site-name" href={localisedPath(view.language, '/')}>
          {NAME}
        </a>
      </header>
      <main class="prose">
        <h1>{heading}</h1>
        <p>{text}</p>
      </main>
    </>,
  );
}
