import type { StoredSeries } from '../../data/rows';
import type { Contact } from '../../domain/contact';
import { htmlDocument, pageTitle } from '../document';
import { SiteHeader } from '../nav';
import { shareImage } from '../share';
import { photographer } from '../structured-data';
import { hasContact, type SiteView } from '../view';
import { WORDS } from '../words';

export function aboutPage(view: SiteView, about: string, rack: readonly StoredSeries[]) {
  const words = WORDS[view.language];
  const paragraphs = about
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const bare = paragraphs.length === 0 && !hasContact(view.contact);
  return htmlDocument(
    view,
    {
      title: pageTitle(words.about),
      description: paragraphs[0] ?? words.tagline,
      image: shareImage(rack[0], view.language),
      data: photographer(view),
      className: 'about',
    },
    <>
      <SiteHeader view={view} />
      <main class="prose">
        <h1 class="visually-hidden">{words.about}</h1>
        {bare && <p class="tagline">{words.tagline}</p>}
        {paragraphs.map((paragraph) => (
          <p>{paragraph}</p>
        ))}
        {hasContact(view.contact) && <ContactSection contact={view.contact} view={view} />}
      </main>
    </>,
  );
}

function ContactSection({ contact, view }: { contact: Contact; view: SiteView }) {
  const words = WORDS[view.language];
  return (
    <section id="contact" aria-labelledby="contact-heading">
      <h2 id="contact-heading">{words.contact}</h2>
      <dl class="credits">
        {contact.email && (
          <>
            <dt>{words.email}</dt>
            <dd>
              <a href={`mailto:${contact.email}`}>{contact.email}</a>
            </dd>
          </>
        )}
        {contact.instagram && (
          <>
            <dt>Instagram</dt>
            <dd>
              <a href={contact.instagram.url} rel="noopener">
                @{contact.instagram.handle}
              </a>
            </dd>
          </>
        )}
      </dl>
    </section>
  );
}
