import type { StoredSeries } from '../../../data/rows';
import { publishWarnings } from '../../../domain/publish-warnings';
import { LANGUAGES } from '../../../domain/language';
import { Checkbox, Problem } from '../../fields';
import { previewUrl } from '../../preview-urls';
import { Saved } from '../../respond';
import { WORDS } from '../../words';
import { formOfSection, type SectionProps } from './editor';

export function PublishSection({ state }: SectionProps) {
  const { series } = state;
  const form = formOfSection(state, 'publish');
  const words = WORDS.publishing;
  const warnings = publishWarnings(series);
  const action = series.published ? 'unpublish' : 'publish';
  return (
    <section id="publish" aria-labelledby="publish-heading">
      <h2 id="publish-heading">{WORDS.editor.publish}</h2>
      <Saved when={state.saved === 'publish'} />
      <div data-refresh="warnings">
        {warnings.length > 0 ? (
          <>
            <h3>{words.warnings}</h3>
            <ul class="warnings">
              {warnings.map((warning) => (
                <li>
                  {words.warning[warning]}
                  {warning === 'neutralColours' && <TakeColours series={series.id} />}
                  {warning === 'notOnHome' && (
                    <>
                      {' '}
                      <a href="/admin/home">{words.homeLink}</a>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>{words.none}</p>
        )}
      </div>
      <p class="saved" aria-live="polite" data-colours-said></p>
      <h3>{words.preview}</h3>
      <div data-refresh="home-preview">
        {series.photos.length > 0 && (
          <div class="home-preview">
            <div class="screen">
              <iframe
                src={`${previewUrl('es', 'home', series.slug)}?framed`}
                title={words.homePreview(series.title.en)}
                loading="lazy"
                tabindex={-1}
              ></iframe>
            </div>
            <Place series={series} rack={state.rack} />
          </div>
        )}
      </div>
      <ul class="previews">
        {LANGUAGES.map((language) => (
          <>
            <li>
              <a href={previewUrl(language, 'home', series.slug)}>
                {language === 'es' ? words.previews.home : words.previews.homeEn}
              </a>
            </li>
            <li>
              <a href={previewUrl(language, 'series', series.slug)}>
                {language === 'es' ? words.previews.series : words.previews.seriesEn}
              </a>
            </li>
          </>
        ))}
      </ul>
      {series.published && <p class="hint">{words.unpublishHint}</p>}
      <form method="post" action={`/admin/series/${series.id}/${action}#publish`}>
        {series.homePosition !== null ? (
          <p>{words.onHome}</p>
        ) : (
          !series.published && (
            <Checkbox form={form} name="home" label={words.alsoHome} stored={true} />
          )
        )}
        <button class="primary">{words[action]}</button>
        <Problem form={form} name="publish" />
      </form>
    </section>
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

/** The way out of a white page: a button, which needs the script, and the section of the look. */
function TakeColours({ series }: { series: number }) {
  return (
    <span class="take-colours">
      <button type="button" data-take-colours={`/admin/series/${series}/look/colours`} hidden>
        {WORDS.ownLook.take}
      </button>
      <a href="#look">{WORDS.ownLook.look}</a>
    </span>
  );
}
