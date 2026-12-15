# FGCH Media

Public church media library for the Foursquare Jesus Cares Media Department.
Plain HTML, CSS and JavaScript, SheetLabs as the database, hosted on Netlify. No build step.
All files sit in one flat folder.

- `index.html` public library (search, filters, pagination, playback, verse of a recent message, light/dark toggle)
- `second.html` add a record (password protected)
- `fourth.html` edit a record by its `__id` (password protected)
- `fall.html` "recording is being uploaded" page
- `config.js` endpoint, page size, Bible API, Christmas switch
- `auth.config.js` admin gate settings (a salted hash, not the password)
- `christmas.css` and `christmas.js` seasonal decorations, removable

Database columns used: `day`, `month`, `year`, `event`, `minister`, `topic`, `text` (Bible reference),
`listenlink`, `__id`. New rows still send `live: "0"` and `livelink: ""` so rows keep their shape.

Bible verses come from https://bible-api.com (KJV by default, change it in `config.js`).

The admin gate is a front-end check for a static site. It keeps casual visitors out, but the SheetLabs
endpoint itself is still public, so it is not a substitute for server-side security.
