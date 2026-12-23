/** Visitors who are not logged in see the collection of DISCOGS_USERNAME. This is what we call its owner. */
export const DEMO_OWNER = 'Bavo';

/** Pages a login can lead back to. A fixed list, so a link can never use the login to lead to another site. */
const RETURN_PAGES = ['/genre', '/artists', '/decades', '/then-and-now', '/vault', '/persona'];

/** Where to go after logging in: the page it was started from, or the homepage. */
export const getReturnPage = (from?: string | null): string => (from && RETURN_PAGES.includes(from) ? from : '/');
