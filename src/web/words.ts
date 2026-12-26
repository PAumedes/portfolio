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
  readonly home: string;
  readonly allWork: string;
  readonly thisSeries: string;
  readonly about: string;
  readonly contact: string;
  readonly chooseSeries: string;
  readonly nextSeries: string;
  readonly publication: string;
  readonly publicationFor: string;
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
    tagline: 'Fotografía de belleza, tests de modelos y editoriales en Buenos Aires.',
    jobTitle: 'Fotógrafo',
    homeTitle: 'Fotografía',
    navigation: 'Principal',
    menu: 'Menú',
    home: 'Inicio',
    allWork: 'Todo el trabajo',
    thisSeries: 'Esta serie',
    about: 'Sobre mí',
    contact: 'Contacto',
    chooseSeries: 'Elegí una serie',
    nextSeries: 'Serie siguiente',
    publication: 'Publicación',
    publicationFor: 'para',
    email: 'Correo',
    categories: { beauty: 'Belleza', test: 'Test de modelo', editorial: 'Editorial' },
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
    tagline: 'Beauty, model tests and editorial photography in Buenos Aires.',
    jobTitle: 'Photographer',
    homeTitle: 'Photography',
    navigation: 'Main',
    menu: 'Menu',
    home: 'Home',
    allWork: 'All work',
    thisSeries: 'This series',
    about: 'About',
    contact: 'Contact',
    chooseSeries: 'Choose a series',
    nextSeries: 'Next series',
    publication: 'Publication',
    publicationFor: 'for',
    email: 'Email',
    categories: { beauty: 'Beauty', test: 'Model test', editorial: 'Editorial' },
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
