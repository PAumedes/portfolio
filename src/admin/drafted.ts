/** A stored series with what a form says applied to it, as the pages take one. */
import type { StoredPerson, StoredSeries } from '../data/rows';
import { applyEdit, type Edit } from '../domain/draft';

/** A person not stored yet has no id: nothing that shows them asks for one. */
export function drafted(
  stored: StoredSeries,
  edit: Edit,
  people: readonly StoredPerson[],
): StoredSeries {
  const made = applyEdit(stored, edit, people);
  return {
    ...made,
    // The address it is looked at by stays the stored one.
    slug: stored.slug,
    credits: made.credits.map(({ role, person }) => ({ role, person: { id: 0, ...person } })),
  };
}
