/**
 * The server of the admin tests: `npm run dev:admin` on this port, which puts the Worker itself
 * 100 above and the stand-in for Access 200 above. playwright.config.ts runs it.
 */
export const ADMIN_PORT = 8793;
export const ADMIN = `http://127.0.0.1:${ADMIN_PORT}`;
/** The Worker without the proxy that signs: what a visitor without Access reaches. */
export const UNSIGNED = `http://127.0.0.1:${ADMIN_PORT + 100}`;
