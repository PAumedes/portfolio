/**
 * The script of the admin. Every page works without it but for uploading; this makes them
 * pleasant. Each part looks for its own hooks and does nothing on a page without them.
 */
import { addPeople } from './credits';
import { focusPicker } from './focus';
import { fitPreview } from './frame';
import { liveLooks } from './look';
import { magazineField } from './magazine';
import { sendOnce } from './once';
import { ownLook } from './own-look';
import { dragToOrder } from './reorder';
import { guardUnsaved } from './unsaved';
import { uploads } from './uploader';

const uploading = uploads(() => void looks.afterUpload());
// Before the rest, so that nothing they do to the page as it loads counts as unsaved.
const forms = guardUnsaved(uploading);
const looks = ownLook(forms);
liveLooks();
focusPicker();
dragToOrder();
addPeople();
magazineField();
sendOnce();
fitPreview();
