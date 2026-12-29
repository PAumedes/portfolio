/**
 * The script of the admin. Every page works without it but for uploading; this makes them
 * pleasant. Each part looks for its own hooks and does nothing on a page without them.
 */
import { liveBar } from './bar';
import { editCredits } from './credits';
import { focusPicker } from './focus';
import { fitPreview } from './frame';
import { liveLooks } from './look';
import { magazineField } from './magazine';
import { sendOnce } from './once';
import { ownLook } from './own-look';
import { colourPairs } from './pairs';
import { layoutPictures } from './pictures';
import { livePreview } from './preview';
import { dragToOrder } from './reorder';
import { contactSheet } from './sheet';
import { tabs } from './tabs';
import { guardUnsaved } from './unsaved';
import { uploads } from './uploader';

const uploading = uploads(() => void looks.afterUpload());
// Before the rest, so that nothing they do to the page as it loads counts as unsaved.
const forms = guardUnsaved(uploading);
const looks = ownLook(forms);
liveLooks();
focusPicker();
dragToOrder();
editCredits();
magazineField();
sendOnce();
contactSheet();
layoutPictures();
colourPairs();
fitPreview();
livePreview();
tabs();
liveBar(forms);
