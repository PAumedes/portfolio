import { html, raw } from 'hono/html';
import { LANGUAGES, localisedPath } from '../domain/language';
import { SHARE_SIZE } from '../domain/share';
import type { SharedImage } from './share';
import { DataBlock } from './structured-data';
import type { View } from './view';
import { LOCALES, NAME } from './words';

/** A photo to fetch before the page is laid out, on the screens `media` names. */
export interface ImagePreload {
  readonly srcset: string;
  readonly sizes: string;
  readonly media: string;
}

interface Head {
  readonly title: string;
  readonly description?: string;
  /** Classes of the body. */
  readonly className: string;
  /** `early` runs before the page is painted; a `deferred` one once it is parsed. */
  readonly script?: { readonly src: string; readonly run: 'early' | 'deferred' };
  readonly preloads?: readonly ImagePreload[];
  readonly image?: SharedImage | undefined;
  /** Facts for search engines. */
  readonly data?: object;
}

/** How a link looks where it is shared. */
function SharedTags(props: {
  origin: string;
  title: string;
  description: string;
  image: SharedImage | undefined;
}) {
  const { origin, title, description, image } = props;
  const address = image && `${origin}${image.url}`;
  return (
    <>
      {image && (
        <>
          <meta property="og:image" content={address} />
          <meta property="og:image:type" content="image/jpeg" />
          <meta property="og:image:width" content={String(SHARE_SIZE.width)} />
          <meta property="og:image:height" content={String(SHARE_SIZE.height)} />
          <meta property="og:image:alt" content={image.alt} />
        </>
      )}
      <meta name="twitter:card" content={image ? 'summary_large_image' : 'summary'} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      {image && (
        <>
          <meta name="twitter:image" content={address} />
          <meta name="twitter:image:alt" content={image.alt} />
        </>
      )}
    </>
  );
}

/** A whole HTML document around `body`. */
export function htmlDocument(view: View, head: Head, body: { toString(): string }) {
  // The body is rendered first: doing so collects the rules of the style element.
  const content = raw(String(body));
  const { language, path, origin, assets, nonce, theme, preview } = view;
  const url = `${origin}${localisedPath(language, path)}`;
  return html`<!doctype html>${(
      <html lang={language}>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{head.title}</title>
          <link
            rel="preload"
            href={assets.font}
            as="font"
            type="font/woff2"
            crossorigin="anonymous"
          />
          {/* No `href`: a browser that cannot choose from the set would fetch a second file. */}
          {head.preloads?.map(({ srcset, sizes, media }) => (
            <link
              rel="preload"
              as="image"
              type="image/webp"
              fetchpriority="high"
              imagesrcset={srcset}
              imagesizes={sizes}
              media={media}
            />
          ))}
          <link rel="stylesheet" href={assets.css} />
          {preview && <link rel="stylesheet" href={preview.css} />}
          <style nonce={nonce}>{raw(theme.css())}</style>
          <link rel="icon" href={assets.favicon} type="image/svg+xml" />
          <link rel="apple-touch-icon" href={assets.touchIcon} />
          <link rel="manifest" href={assets.manifest} />
          {head.description && (
            <>
              <meta name="description" content={head.description} />
              <link rel="canonical" href={url} />
              {LANGUAGES.map((other) => (
                <link
                  rel="alternate"
                  hreflang={other}
                  href={`${origin}${localisedPath(other, path)}`}
                />
              ))}
              <link rel="alternate" hreflang="x-default" href={`${origin}${path}`} />
              <meta property="og:type" content="website" />
              <meta property="og:site_name" content={NAME} />
              <meta property="og:locale" content={LOCALES[language]} />
              <meta property="og:title" content={head.title} />
              <meta property="og:description" content={head.description} />
              <meta property="og:url" content={url} />
              <SharedTags
                origin={origin}
                title={head.title}
                description={head.description}
                image={head.image}
              />
            </>
          )}
          {head.data && <DataBlock data={head.data} />}
          {/* In the head, so it hears of photos that fail while the page is still arriving. */}
          <script src={assets.photos}></script>
          {head.script && (
            <script src={head.script.src} defer={head.script.run === 'deferred'}></script>
          )}
        </head>
        <body class={preview ? `${head.className} previewing` : head.className}>
          {content}
          {preview?.bar}
        </body>
      </html>
    )}`;
}

export const pageTitle = (title: string): string => `${title} · ${NAME}`;
