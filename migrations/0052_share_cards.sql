-- A story's own share card (src/seo.js): the picture shown when it is shared on WhatsApp,
-- Facebook or X, uploaded on the Stories desk. Empty: the card the app makes (src/ogcard.js).
-- Not used for wire rewrites and briefs (they carry no photos).
ALTER TABLE articles ADD COLUMN share_url TEXT NOT NULL DEFAULT '';
