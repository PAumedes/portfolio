import type { Child } from 'hono/jsx';
import { LANGUAGES, localisedPath } from '../domain/language';
import { hasContact, type SiteView } from './view';
import { LANGUAGE_NAMES, WORDS } from './words';

/**
 * The way around the site. The portfolio is always in sight; on phones the rest is behind a menu,
 * a popover, so it needs no script.
 */
export function Nav({ view, extra }: { view: SiteView; extra?: Child }) {
  const { language, path, contact, addresses } = view;
  const words = WORDS[language];
  const to = (target: string) => localisedPath(language, target);
  return (
    <nav class="nav" aria-label={words.navigation}>
      <a href={to('/work')} aria-current={path === '/work' ? 'page' : undefined}>
        {words.portfolio}
      </a>
      <button type="button" class="menu-button" popovertarget="menu">
        {words.menu}
      </button>
      <div id="menu" class="menu" popover="auto">
        {extra}
        <a href={to('/about')} aria-current={path === '/about' ? 'page' : undefined}>
          {words.about}
        </a>
        {hasContact(contact) && <a href={`${to('/about')}#contact`}>{words.contact}</a>}
        {LANGUAGES.filter((other) => other !== language).map((other) => (
          <a href={addresses.page(localisedPath(other, path))} lang={other} hreflang={other}>
            {LANGUAGE_NAMES[other]}
          </a>
        ))}
      </div>
    </nav>
  );
}

/** The top of every page but the home: the name, which leads home, and the navigation. */
export function SiteHeader({ view }: { view: SiteView }) {
  return (
    <header class="site-header">
      <a class="site-name" href={view.addresses.page(localisedPath(view.language, '/'))}>
        {NAME_PARTS.join(' ')}
      </a>
      <Nav view={view} />
    </header>
  );
}

export const NAME_PARTS = ['Patricio', 'Aumedes'] as const;
