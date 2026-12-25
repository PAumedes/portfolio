/**
 * The script of the admin. Every page works without it but for uploading; this makes them
 * pleasant. Each part looks for its own hooks and does nothing on a page without them.
 */
import { liveLooks } from './look';
import { guardUnsaved } from './unsaved';

// Before the rest, so that nothing they do to the page as it loads counts as unsaved.
guardUnsaved(() => false);
liveLooks();
