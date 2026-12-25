/** Every fixed text of the admin. It is in English alone: the owner is its only reader. */
export const WORDS = {
  admin: 'Admin',
  navigation: 'Admin',
  series: 'Series',
  homePage: 'Home page',
  people: 'People',
  texts: 'Texts',
  viewSite: 'View site',
  logOut: 'Log out',
  notFound: 'There is nothing at this address.',
  failed: 'Something went wrong. Nothing may have been saved. Try again.',
  forbidden: 'Forbidden',
  upload: {
    notJpegType: 'Send a JPEG file.',
    tooLarge: 'The file is above 20 MB. Export it smaller and try again.',
    noSeries: 'This series does not exist any more.',
    noPhoto: 'The uploaded file is gone. Upload it again.',
    unfinished: 'Some sizes are still missing. Try again.',
    elsewhere: 'This photo already belongs to a series.',
  },
} as const;
