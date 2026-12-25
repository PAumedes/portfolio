/**
 * The script of the admin. Every page works without it but for uploading; this makes them
 * pleasant. Each part looks for its own hooks and does nothing on a page without them.
 */
import { guardUnsaved } from './unsaved';

guardUnsaved(() => false);
