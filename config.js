/* =====================================================================
   FGCH Media — site configuration
   ===================================================================== */
window.FGCH_CONFIG = {
  /* SheetLabs endpoint (unchanged from the original project). */
  api: 'https://sheetlabs.com/ET/MediaDB_1',

  /* Bible verse display (https://bible-api.com, free, no key). Change the
     translation code if you prefer another, e.g. 'web' or 'asv'. */
  bible: { api: 'https://bible-api.com/', translation: 'kjv', latestCount: 5 },

  /* Records shown per page in the public library. */
  pageSize: 10,

  /* Christmas decorations.
     Set enabled to false to turn them off completely. While enabled, they
     appear only between `from` and `until` (MM-DD, inclusive, and the window
     may cross New Year), so they switch themselves off after the season. */
  christmas: { enabled: true, from: '12-01', until: '01-06' }
};
