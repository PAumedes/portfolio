import type { PhotoStore } from '../media/photo-store';

/** Removes what it can. What it cannot, the daily sweep finds. */
export async function deleteFiles(
  store: Pick<PhotoStore, 'delete'>,
  keys: readonly string[],
): Promise<void> {
  for (const key of keys) {
    try {
      await store.delete(key);
    } catch (error) {
      console.error(error);
    }
  }
}
