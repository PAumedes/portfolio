/**
 * The preview beside the controls. Without the script it is of what is stored; the script draws
 * what is chosen, by sending the form to `data-draft-…`.
 */
import type { StoredSeries } from '../../../data/rows';
import { LANGUAGES } from '../../../domain/language';
import { previewUrl, draftUrl } from '../../preview-urls';
import { WORDS } from '../../words';
import type { SectionProps } from './editor';

export function PreviewPane({ state }: SectionProps) {
  const { series, rack } = state;
  const words = WORDS.publishing;
  return (
    <section
      class="preview"
      aria-label={words.preview}
      data-preview
      data-draft-home={draftUrl('es', 'home', series.id)}
      data-draft-series={draftUrl('es', 'series', series.id)}
    >
      <Switches />
      <div data-refresh="preview">
        {series.photos.length > 0 ? (
          <>
            <div class="home-preview" data-preview-stage>
              <div class="screen">
                <iframe
                  src={`${previewUrl('es', 'home', series.slug)}?framed`}
                  title={words.homePreview(series.title.en)}
                  loading="lazy"
                  tabindex={-1}
                ></iframe>
              </div>
            </div>
            <div class="under">
              <Place series={series} rack={rack} />
              <div class="saved-pages">
                <span>{words.saved}</span>
                <ul class="previews">
                  {(['home', 'series'] as const).map((page) =>
                    LANGUAGES.map((language) => (
                      <li data-page={page}>
                        <a href={previewUrl(language, page, series.slug)}>
                          <span class="of-page">{words.previews[page]}</span>
                          {words.previews[language]}
                        </a>
                      </li>
                    )),
                  )}
                </ul>
              </div>
            </div>
          </>
        ) : (
          <p>{words.noPreview}</p>
        )}
      </div>
      <p class="preview-said" role="status" data-preview-said></p>
    </section>
  );
}

/** Which page and screen the preview shows. They work with the script alone, which shows them. */
function Switches() {
  const words = WORDS.publishing;
  return (
    <div class="switches" data-preview-switches hidden>
      <div role="group" aria-label={words.pages}>
        {(['home', 'series'] as const).map((page) => (
          <button type="button" data-preview-page={page} aria-pressed={String(page === 'home')}>
            {words.page[page]}
          </button>
        ))}
      </div>
      <div role="group" aria-label={words.screens}>
        {(['laptop', 'phone'] as const).map((screen) => (
          <button
            type="button"
            data-preview-screen={screen}
            aria-pressed={String(screen === 'laptop')}
          >
            {words.screen[screen]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Where among the papers of the home page the series will be, as the preview shows. */
function Place({ series, rack }: { series: StoredSeries; rack: readonly StoredSeries[] }) {
  const words = WORDS.publishing;
  const at = rack.findIndex(({ id }) => id === series.id);
  const [first] = rack;
  const opener = first?.title.en;
  return (
    <p class="place">
      {at < 0 ? words.offPapers(opener) : words.place(at, rack.length, opener)}{' '}
      <a href="/admin/home">{words.order}</a>
    </p>
  );
}
