-- The magazine's pictures (src/magazine.js): {<article id>: {url, credit, page, src}} per issue.
-- src: "auto" (found under a free licence), "editor" (chosen or uploaded on the Magazine desk),
-- "none" (the editor took the picture out). A story's own photo is used when it has one.
ALTER TABLE magazine_issues ADD COLUMN pics TEXT NOT NULL DEFAULT '{}';
