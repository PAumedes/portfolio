/** Every fixed text of the public site, in both languages. */
import type { Role } from '../domain/credits';
import type { Language } from '../domain/language';
import type { Category } from '../domain/series';

export const NAME = 'Patricio Aumedes';

export interface Message {
  readonly heading: string;
  readonly text: string;
}

export interface Words {
  readonly tagline: string;
  readonly jobTitle: string;
  readonly homeTitle: string;
  readonly navigation: string;
  readonly menu: string;
  readonly portfolio: string;
  readonly viewSeries: string;
  readonly about: string;
  readonly contact: string;
  readonly chooseSeries: string;
  readonly nextSeries: string;
  readonly publishedIn: string;
  /** The label of a category that stands among the credits. */
  readonly category: string;
  /** Between the last two of a list. */
  readonly and: string;
  readonly email: string;
  readonly categories: Record<Category, string>;
  readonly roles: Record<Role, string>;
  readonly seriesWith: (name: string) => string;
  readonly notFound: Message;
  readonly failed: Message;
}

/** The name of each language, in that language. */
export const LANGUAGE_NAMES: Record<Language, string> = { es: 'Español', en: 'English' };

export const LOCALES: Record<Language, string> = { es: 'es_AR', en: 'en_US' };

export const WORDS: Record<Language, Words> = {
  es: {
    tagline: 'Fotografía de beauty, test shots y editoriales en Buenos Aires.',
    jobTitle: 'Fotógrafo',
    homeTitle: 'Fotografía',
    navigation: 'Principal',
    menu: 'Menú',
    portfolio: 'Portfolio',
    viewSeries: 'Ver serie',
    about: 'Sobre mí',
    contact: 'Contacto',
    chooseSeries: 'Elegí una serie',
    nextSeries: 'Serie siguiente',
    publishedIn: 'Publicado en',
    category: 'Categoría',
    and: 'y',
    email: 'Email',
    categories: { beauty: 'Beauty', test: 'Test shot', editorial: 'Editorial' },
    roles: {
      model: 'Modelo',
      agency: 'Agencia',
      makeup: 'Maquillaje',
      hair: 'Pelo',
      styling: 'Estilismo',
      retouch: 'Retoque',
    },
    seriesWith: (name) => `Series con ${name}.`,
    notFound: { heading: 'Página no encontrada', text: 'La dirección que buscás no existe.' },
    failed: { heading: 'Algo salió mal', text: 'Probá de nuevo en un momento.' },
  },
  en: {
    tagline: 'Beauty, test shots and editorial photography in Buenos Aires.',
    jobTitle: 'Photographer',
    homeTitle: 'Photography',
    navigation: 'Main',
    menu: 'Menu',
    portfolio: 'Portfolio',
    viewSeries: 'View series',
    about: 'About',
    contact: 'Contact',
    chooseSeries: 'Choose a series',
    nextSeries: 'Next series',
    publishedIn: 'Published in',
    category: 'Category',
    and: 'and',
    email: 'Email',
    categories: { beauty: 'Beauty', test: 'Test shot', editorial: 'Editorial' },
    roles: {
      model: 'Model',
      agency: 'Agency',
      makeup: 'Makeup',
      hair: 'Hair',
      styling: 'Styling',
      retouch: 'Retouch',
    },
    seriesWith: (name) => `Series with ${name}.`,
    notFound: { heading: 'Page not found', text: 'There is nothing at this address.' },
    failed: { heading: 'Something went wrong', text: 'Please try again in a moment.' },
  },
};
