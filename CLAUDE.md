# reymenta

The audience side of Reymenta (**next: 22 January 2027, 18h, La Traverse, Vence**: the FRAUG presents Live 13, then Reymenta + guests (La Vida Music) play live, the audience plays along; `web/public/fraug/` updated 2026-12-23. **First: 18 December 2026**: a collaborative audiovisual jam right after the French Riviera Ableton User Group meeting; no Reymenta set performed that night, the 23 January 2027 date is cancelled; run sheet `../abletonmeeting/run-of-show.md`): a phone page and an audience server that turns the
room's tilt/shake/touch/emoji into Cinder uniforms `iAud0..iAud31` (260..291). Overview, decisions and the plan:
`../studies/reymenta-audience.md`. How to run: `README.md`.

- Git `main`, GitHub `brucelane/reymenta` (public; the 2014 repo of that name, its old history deleted on 2026-11-14).
- TypeScript, pnpm, Vite + React (plain CSS), `ws`. AGPL-3.0-or-later. Version `Y.M.D.N` (6.11.14.1), bumped
  on every change (the user's rule for every repo).
- `src/room/`: pure room logic shared by the server and, later, the browser `/screen` demo: `protocol.ts`
  (messages, validation: everything from a phone is untrusted), `layout.ts` (1 centered, row of 3, 3x3, 4x4...),
  `names.ts` (FR/EN animal names from the phone id, no typing), `room.ts` (join/leave/timeout, emoji rate,
  aggregates; `AUD` maps the iAud indexes).
- `src/server/`: `main.ts` (phones on `/ws`, 20 msg/s cap per phone, values to Cinder 20 times a second when
  changed, `GET /status`), `cinder.ts` (client of TSWebsocketServer as `app=mid`, reconnects).
- `web/`: the phone page (join, FR/EN, motion permission from the tap, tilt/shake/touch at ≤10 msg/s when
  changed, emoji row, wake lock). `pnpm dev` = https on the LAN (`@vitejs/plugin-basic-ssl`), `/ws` proxied.
- `scripts/fake-phones.ts` (`pnpm bots N`), `scripts/make-icons.ps1` (icons from `web/public/logo.png`, the
  ReyMenta logo from `C:\ReyMenta\ReyMentaLogo.png`).
- Cinder: `iAud0..31` added in Cinder-VDR `VDUniforms` (2026-11-14), declared in `assets/shadertoy.vd`, named in
  the WebApp's `cinderUniforms.ts`. Test shader: `assets/glsl/audiencetest`.

## Google Play: installing a test build on a phone

The app (`com.videodromm.reymenta`) isn't public: **Play's search never shows it** until production, even to
testers. A tester gets it only through the track's links, after these steps (release steps and listing:
`store/google-play/listing.md`):

1. **A release on the track.** Play Console > Test and release > Testing > *Internal testing* (or *Closed testing*)
   > Create release > upload the AAB (`pnpm deploy:android --release`; a new versionCode each time) > Save > Review
   > **Start rollout**. Internal: available within minutes, no review. Closed: Google reviews it first (hours to
   days; Publishing overview shows the state).
2. **The list ticked on that track.** Same track > *Testers* tab: creating the email list ("reymenta") isn't
   enough, its **checkbox must be ticked** for this track, then **Save**. Each track (internal, closed) has its own
   tester selection.
3. **The opt-in link.** Same *Testers* tab, "Join on the web" / "Copy link"
   (`https://play.google.com/apps/internaltest/...` for internal, `https://play.google.com/apps/testing/com.videodromm.reymenta`
   for closed). Open it **signed in with the tester's Google account** (batchass06@gmail.com), in the phone's
   browser or on a PC, and tap **Become a tester / Accept**.
4. **Install.** From the opt-in page's "download it on Google Play" link, or
   `https://play.google.com/store/apps/details?id=com.videodromm.reymenta`. The Play Store app on the phone must be
   on **that same account** (avatar top right > switch account). "Item not found" = the account isn't on the list,
   hasn't accepted, or the rollout isn't done yet; wait a few minutes, clear the Play Store's cache, try again.
5. A **debug APK** already on the phone (`pnpm deploy:android`, other signing key) blocks the Play install:
   uninstall it first. Updates then come through the Play Store like any app.

Internal testing (up to 100 testers) is for trying builds; it **doesn't count** toward production access. The
requirement (personal developer account) is the **closed** track: at least 12 testers opted in for 14 days in a
row. The same email list can be ticked on both tracks; the closed track's opt-in link is the one to share.

## History

- 2026-11-14: created on the Acer. Milestone 1 (LAN, end to end): checked with 30 fake phones -> server ->
  TSWebsocketServer -> a stand-in Cinder (`app=vdc`): 676 iAud values in 9 s, `/status` count 30. `pnpm test`
  5/5, `pnpm build` 61 KB gzipped. Not tried yet: a real phone (https page on the LAN), the real Cinder with
  `audiencetest`. Icons and splash sources generated from the logo.

- 2026-11-15: Android app (Capacitor 8, server discovery via capacitor-lan + mDNS `_reymenta._tcp`), Google Play prep (signed AAB, upload key in `%USERPROFILE%\.android-keys`, store graphics and phone/tablet screenshots, listing texts, privacy policy at assets.batchass.fr/reymenta/privacy.html), `pnpm bump`. **The app was set up on Google Play by the user (2026-11-15).** Next on Play: the closed test (12 testers opted in for 14 days in a row) before production can be requested.

- 2026-11-15: cloud path (Azure Web PubSub `sophiaantipolis`, hub `reymenta`, room `reymenta` in `.env`) checked end to end: `scripts/cloud-check.ts` joined through Azure and got its welcome from the audience server. SWA created by the user (Free, GitHub deployment, workflow `.github/workflows/azure-static-web-apps-zealous-island-06f2fc203.yml` committed by the portal): deployed on every push to `main`, default address https://zealous-island-06f2fc203.8.azurestaticapps.net; a phone using that `/api/join` got its welcome through Azure (2026-11-15). `live.videodromm.com` live with Azure's certificate the same day (checked by the user, and `/api/join` there).
- 2026-11-19 (6.11.19.1): **the playing bass tab on the phone** (`studies/reymenta-workshop.md` step 1). The audience
  server reads every transport state TSWebsocketServer relays (`cinder.ts` `onRaw`): Cinder's (its position + the
  track's bpm from track.json + the tab's `cycleBeats`) and, since today, the WebApps' (`cycle`, `cps`: their wav or
  their Strudel pane); Cinder wins while fresh (`src/server/tabFollow.ts`). Phones open a "Bass tab" view (header
  button): `{t:"tab",on}` → the track's tab once, compact (`TabMsg`: `[beat, string, fret, dur]`, sections, title;
  ~9 KB for Hex Bolt) and `{t:"clock"}` every second while playing and on every change; only those phones (cloud
  quota). The phone (`web/src/TabView.tsx`) draws 3 bars with a playhead it moves between clocks; the tab view is
  re-requested after a reconnect. Tests `test/tabfollow.test.ts` (19/19 in all); checked against a stand-in
  TSWebsocketServer and phone (tab once, clock 1/s, stop). Not tried on a real phone yet.
- 2026-11-19 (6.11.19.2): **steps 2 and 3 of `studies/reymenta-workshop.md`.** `src/core/`: copies of the WebApp's
  pure modules (songGrid, scales, bassist, strudelLength, midiFile, alsImport) made by `pnpm sync-core`
  (`scripts/sync-core.mjs`); never edit them here, `test/core.test.ts` fails when they differ from the WebApp's.
  **The Workshop** (offline, FR/EN, `web/src/workshop/`, lazy-loaded: 18 KB gzipped, nothing added to the Show
  page): start screen "Show" / "Workshop" (remembered; a QR link always opens the Show); the user's library in
  IndexedDB (localStorage fallback) with export (whole library, or one track.json / tab.json / setlist) and import
  (type detected, replace or keep both, validated); setlists and tracks (public setlists read-only with "copy to
  mine"); bass tab view (`web/src/TabView.tsx`, still mode) and editor (16th grid × 4 strings, number pad, lengths,
  bars, sections; notes outside E1–D3 or on open strings other than low E in orange; files stay `TabData`:
  notes in `song.tracks.tabbass`, strings in `overrides`, `tab` from `fretBass`); fretboard (bass 4/5, guitar 6,
  4 tunings, 12/24 frets, the track's key); artists and About pages. Public catalogue (`catalogue.ts`): the
  audience server's `GET /api/library/<path>` (`src/server/library.ts`, read-only, JSON/PNG, CORS `*`, folder
  `assets/public/library` or `LIBRARY_DIR`), else https://assets.batchass.fr/library/, cached for offline; opening a
  public track copies it into the library. The library itself is built by `live/build-public-library.mjs` (root
  repo), which also writes the bundled offline copy `web/src/workshop/artists.json`. Tests 32/32 (workshop 11);
  clicked through in headless Edge at phone size. Not tried on a phone or in the Android app (downloads from its
  WebView may do nothing; the page says so). BEAD tuning listed but disabled (`fretBass` is 4-string).
- 2026-11-19 (6.11.19.3): **step 4: Strudel and the drum tab in the Workshop.** `web/src/workshop/strudelEngine.ts`
  (a slim copy of the WebApp's engine: `@strudel/web/web.mjs` 1.3.0 + soundfonts 1.3.0, 10 s per sound list, the
  audio resumed inside the click, `.early()`, the end of a full track, `.bassist()`), `StrudelSection.tsx` (CodeMirror,
  Play/Stop, bar n/N, scrub + section buttons, import/export `.strudel.js`, revert to the public original; the bass tab
  follows the playing bar; code from a file or the catalogue runs only on Play), `drums.ts` + `DrumSection.tsx` (a drum
  grid per bar, 16 kits, toggles, generated `s(arrange(...)).bank(kit)` code, "read the drums from the patch" by
  querying its haps, "add to the patch"). The library keeps `patches` and `drums`. `@strudel/core/mini/transpiler`
  1.2.6 are dev dependencies for the Node tests only (one engine copy in the bundle). Sizes gzip: Show 69.8 KB, the
  Workshop's first screen 25 KB, the Strudel chunk 364 KB (+19 KB soundfonts). Tests 39/39; clicked through in headless
  Edge (Ambivalence plays and its bass tab follows; its drums read as 136 bars). Not heard on a real phone yet.
- 2026-11-19 (6.11.19.4): **step 5: Hydra in the Workshop.** `web/src/workshop/HydraSection.tsx` (hydra-synth 1.4.0,
  AGPL, `makeGlobal: false`; canvas under a CodeMirror overlay with adjustable opacity; Ctrl+Enter line/selection,
  Alt+Enter block, Ctrl+Shift+Enter all, Ctrl+Shift+H hide code; Run / Hide / Mic buttons; code from a file or the
  catalogue runs only on Run; the microphone only after a tap; nothing runs when the section is closed),
  `hydraComplete.ts` (52 functions with parameters and defaults read from hydra-synth's `glsl-functions.js`, snippets
  + a parameter hint), `hydraShortcuts.ts` (the user's 32 Ctrl+Space shortcuts from his 2021 editor
  `C:/cpp/hydra/BruceHydrasophiadigitalart.fr/hydra-server/app/src/editor.js`; `ch` calls `chromatic()`, not built into
  Hydra), `hydra.ts` (64 KB cap, a dark starter with the track's bpm, free sketches). Library: `hydra: {<folder>: code}`
  and `sketches: [{id, title, code}]`. Sizes gzip: Show 69.8 KB, Workshop 26.9 KB, Hydra 67.3 KB, CodeMirror 148.8 KB
  (shared with Strudel), Strudel 224.9 KB. Tests 46/46; headless Edge (SwiftShader WebGL) ran it; APK rebuilt and
  installed on the phone. Not tried on a phone GPU yet.
- 2026-11-19 (6.11.19.6): **step 6: exports and grooves.** A track's Exports section (`ExportSection.tsx`,
  `songExport.ts`): MIDI (bass tab, drum tab on channel 10 with GM keys, one track per sound of the patch from its
  haps with note ends; tempo, time signature, sections as markers), Ableton `.als` written in the browser
  (`alsWrite.ts`, a port of TSWebsocketServer's `alsExport.ts` on strings: MIDI tracks only, tempo, locators, 4/4 as the
  template; `als/empty.als` 12 KB in its own chunk; `CompressionStream`), the whole track as one library JSON.
  Grooves (`GroovesScreen.tsx`): strudel-flow (https://app.videodromm.com/, configurable) in an iframe + new tab;
  pasted code plays, goes into a track's patch (`addToPatch`) or starts a track; a strudel-flow JSON is recognised
  (its generator needs strudel-flow's node registry: not ported). Tests 51/51. Not opened in Live or a DAW yet.
  **Release AAB** built the same day for the Google Play closed test (versionCode 6111906).
- 2026-11-20 (6.11.20.1): **tuner, practising the tab, Ableton extras, Link.**
  - Tuner (`web/src/tuner/`: `pitch.ts` McLeod pitch method, 4096-sample window: holds a low B 31 Hz without
    octave jumps; `mic.ts` microphone without echo cancelling / noise suppression / auto gain, own AudioContext;
    `Tuner.tsx` needle ±50 cents, green within ±3, by string or chromatic, the fretboard's instruments/tunings, A4
    432–445, tap a string for its tone). Own chunk (2.3 KB gzip), button on the Show page (next to Bass tab) and in
    the Workshop (home + header 𝄞).
  - Practice section of a track (`PracticeSection.tsx`, `practice.ts`, lazy, 6.9 KB): Play along / Listen / Step.
    The patch chained into a practice pattern (`practiceCode`: parts all / without the bass / bass alone / click,
    bass = `.color("bass")`; `.ribbon` loop of bars or a section; `.late` count-in with a sine click; `.slow` speed
    50–110 %); engine `playRaw`; tab with now/next colours, "now / next" boxes (string, fret, finger), the neck.
    Listen: the microphone against the tab (`Scorer`: ±80 ms before / up to 300 ms after each onset, an octave off
    accepted, latency setting kept, default 150 ms), score per section, bars missed on the last pass → loop one.
    Step: nothing plays, the tab waits for each note (`Stepper`: 3 readings, a repeated note needs a new attack).
    A track with no patch practises over a click at its tempo.
  - Ableton: Exports have a click track (GM 76/77), a count-in bar, a Session scene per section (every clip slot
    list resized, each part's section as a looping clip), and a **practice set** (loop on chosen bars, tempo × speed,
    bass tracks muted, click). Import / export takes an **.als**: its MIDI tracks listed, the bass guessed (name, else
    lowest), the chosen one read as the tab (`alsTab.ts`: renamed "tabbass" in the XML, then core `parseAls`).
    No Drum Rack written: the drums are on GM keys, which Live's kits already follow.
  - Ableton Link (`src/server/link.ts`, optional): `LINK=1 pnpm run server` with `@ktamas77/abletonlink` installed by
    hand (`pnpm add -O`, native build; not installed: the install was blocked in the session), Live's Start Stop Sync
    on. A third tab-clock source in `tabFollow.ts` (Cinder > Live playing > WebApp): Link has no song position, so
    Live's start = bar 1 (`LINK_FROM_BAR`), the folder = the last one Cinder/a WebApp named (`LINK_FOLDER`).
    `/status` shows `tabClock` and `link`.
  - Tests 75/75 (practice 9, alstab 3, export +1, tabfollow +1). Not tried yet: a real phone's microphone (tuner,
    listen, step), the sets in Live, Link with Live.
- 2026-11-20 (6.11.20.2): **the Jam** (`../studies/reymenta-jam.md`, for the Ableton meeting): a third start button
  (Show | Jam | Workshop). The phone joins the room as for the Show, then `{t:"jam",on}`; it picks a track
  (`jt`), plays pads (`jn`: held = note on until released), moves knobs (`jk`) and launches clips (`jc`).
  - `src/jam/config.ts`: `jam.json` (default `assets/jam/jam.json`, `JAM_FILE`): MIDI output name, tempo, quantize,
    root + mode, `clipChannel`, up to 12 tracks (notes: octave/octaves/voices; drums: named pads; fx: knobs; each
    with CC knobs and clips = a note on `clipChannel` that the organiser MIDI-maps to a clip slot in Live), validated.
  - `src/jam/jam.ts`: pads over the scale only (`padNote`), a note shared by phones sounds once, `voices` cap per
    track, notes on Link's beat grid (`quantize`, 1/16) when Link has a peer (else at once), note offs after their
    note on, 10 s max hold, a phone leaving releases its notes; knobs = average of the phones moving them (15 s),
    sent as CCs 20/s when changed; clips only those switched on, 2 s cooldown per phone; the organiser's scale
    change ends held notes.
  - Server (`main.ts`): MIDI out through TSWebsocketServer `{"event":"midimsg",port,messages}` (TSWS 6.11.20.1
    added `noteon`/`noteoff` there); closed until `POST /admin/jam/on` (localhost + X-Token like the other admin
    routes; also `off`, `reload`, `clip/<track>/<clip>/on|off`, `scale/<root>/<mode>`) or `JAM_OPEN=1`; state to
    the Jam phones when it changes (2/s max), the beat each second (`jbeat`); `/status` has `jam`.
  - Phone (`web/src/jam/JamView.tsx`, lazy, 3 KB gzip): track list (kind, players), scale pads in rows by octave
    (root in the track's colour, degrees around the hue circle, note names FR/EN, multi-touch, velocity from the
    finger's height), drum pads, clip buttons, knobs (8 msg/s), an XY pad for an effect with 2 knobs, a 4-beat
    pulse.
  - Tests 83/83 (jam 8: one real bug found, the first clip launch refused within 2 s of the clock's origin).
    End to end with the real server, a stand-in TSWebsocketServer and a scripted phone: note on/off, CC, clip,
    a switched-off clip refused, a held note released when the phone left. Not tried: real phones, Live, Link.

## Next

- Try on real phones (several Android, one iPhone; no Apple developer account needed for the web page) and in
  Cinder with `audiencetest`.
- Cinder audience pass + data texture (per-phone circles and lines), the timeline's Audience routing node,
  `/screen` + solo mode, Azure Web PubSub (`reymenta` hub on `sophiaantipolis`) + `/api/join` on the SWA, PWA
  service worker.
- 2026-11-16: QR code for https://live.videodromm.com (iPhones join through the web page, no iOS app):
  `web/public/qr.png` (512 px, served at `/qr.png` after the next deploy) and `assets/images/reymenta-qr.png`
  (1024 px), shown by the new Cinder folder `assets/glsl/reymentaqr` (copy of `qrcode`: `inputImage.fs`, fbo0's
  image = the QR). Made with the `qrcode` npm package (1.5.4, scratch install, not a dependency). Not in the
  setlist `assets/reymenta.json` yet. The audience server must run (`pnpm run server`) for the page to connect.
- 2026-11-16: per-phone look: `iAud16..31` = the first 8 phones' own look (x, y; finger while touching, else tilt;
  0.5 = ahead), in join order (= slot order = the eyes' order). `assets/glsl/audiencetest/audience_eyes.glsl`
  `phoneLook()`: eye i follows phone i, eyes beyond 8 the room average (iAud1/2, 7/8). Test in `test/room.test.ts`
  (9/9); both audiencetest shaders compile in WebGL2 (`pnpm glsl-check`). Tried with 2 phones (an iPhone through
  live.videodromm.com, the Android app on the LAN). Note: stopping a background `npx tsx` leaves its node child
  holding port 5191 (EADDRINUSE on restart): stop the node process itself.
- 2026-11-17: **the gate on `/api/join`** (`studies/show-access.md`): a token only inside the show window and with
  the show's code. SWA application settings: `SHOW_CODE` (required: without it every join answers 503),
  `SHOW_ROOM` (default reymenta, the only room accepted), `SHOW_OPEN_FROM`/`SHOW_OPEN_UNTIL` (ISO with offset;
  tokens end at UNTIL), `SHOW_FORCE` open|closed, `JOIN_ORIGINS`. CORS only for live.videodromm.com, the SWA's
  default address and the app's origins. The page reads `?k=` from the QR, keeps it (`reymenta:k`), removes it
  from the address bar, shows "the room opens at…" (retries every 30 s) or a code field (numeric) on 403.
  `pnpm show-qr [code]` makes a 6-digit code and `assets/images/reymenta-qr-show.png` (QR + the code written
  under it; git-ignored, the assets repo is public), shown by `assets/glsl/reymentaqr`. Tests `test/join.test.ts`
  (13/13 with the others). The LAN path (phones on the show Wi-Fi to the local audience server) has no gate.
- 2026-11-17: **open/close** and **Turnstile**. Audience server: `POST /admin/open|close` (localhost only, with
  TSWebsocketServer's token as `X-Token`), `/status` has `open`; closed = every LAN socket closed, the room's cloud
  phones closed through Web PubSub REST (`closeConnections` on the "out" group and each user, `src/cloud/wps.ts`),
  and any phone that comes back closed at once (cloud: once per phone every 10 s); `SHOW_CLOSED=1` starts closed.
  Checked: 3 fake phones out on close, back on open; a cloud connection cut 0.24 s after the REST call. Operator:
  `live/Show-Access.ps1 status|open|close|window|plan` (the audience server + the SWA settings through az when
  installed, else it prints them). Turnstile: `/api/config` gives the page `TURNSTILE_SITEKEY`; the page runs the
  widget (`web/src/turnstile.ts`, interaction-only, `#turnstile`) and sends `&t=`; `/api/join` checks it with
  Cloudflare when `TURNSTILE_SECRET` is set (`TURNSTILE_SOFT=1` lets phones in if Cloudflare can't be reached).
  Tests 14/14 (Cloudflare mocked).
- 2026-11-17: the whole gate checked on a real phone on mobile data (live.videodromm.com/?k=…): code from the
  link, Turnstile, token, welcome from the audience server (`cloudPhones: 1`). Bug found on the way: the Turnstile
  slot had `id="turnstile"`, which made `window.turnstile` the div (browsers' named access), so joining never
  started; now `#cf-turnstile-slot` and the API checked by `render` being a function (6.11.17.4). Don't give an
  element an id that matches a global a script expects.
- 2026-11-17: tilt didn't work on an old phone: tilt and shake now fall back to the accelerometer's gravity vector
  (`accelerationIncludingGravity`) when the orientation event (gyroscope) doesn't come for a second, or the linear
  acceleration is missing (`web/src/sensors.ts`); `?debug` shows the source (gyro / accel / none) and the values.
  Permission check accepts a phone with DeviceMotionEvent only. Not tried on that phone yet.
- 2026-11-17: the accelerometer fallback for tilt/shake confirmed on the user's old phone.
- 2026-11-17: **emojis on screen.** `iAud9..15` = 😍 🤯 👏 🚀 🌀 💜 🎛️ each on its own (`AUD.each`): every tap adds
  1/`EMOJI_SLOTS` (12), fading with `EMOJI_FADE_MS` (2.5 s, gone after ~7 s); 🔥 stays on `iAud5`. Shader
  `assets/glsl/audiencetest/audience-emojis.glsl` (moved there the same day; the Reymenta folders name it `glsl/audiencetest/audience-emojis.glsl`, which Cinder resolves from the assets root) draws
  one emoji per tap rising like a bubble, from `assets/images/emoji-atlas.png` (`pnpm emoji-atlas`: Noto Emoji
  2D/png/128, Apache 2.0, notice in `emoji-atlas.LICENSE.txt`). Each Reymenta folder has it as its last fbo
  (`fbo8.json` = `iWeight8`; `sky`: `fbo7.json` = `iWeight7`): hidden until that weight is raised (Cinder doesn't
  even render an fbo at weight 0). Also `audiencetest/fbo2.json`. `/status` shows 16 values. Tests 15/15; 10 fake
  phones: values rise per tap and fall back to 0 after they leave. Not seen in Cinder yet.
- 2026-11-17: **the emoji row is hidden until a track opens it.** A track opens it with `"audienceEmojis": true` in
  its `track.json` (set on `audiencetest` only; the Reymenta tracks are off until you add the line). The audience
  server reads Cinder's folder from what TSWebsocketServer relays (folder announcements, transport state:
  `cinder.ts` `onFolder`), then sends `{t:"emojis", on}` to every phone (LAN sockets; cloud: sendToGroup on the
  room's "out" group) and with each welcome; emoji taps are ignored while hidden. Operator override:
  `POST /admin/emojis/on|off|auto` = `live/Show-Access.ps1 emojis on|off|auto`; `/status` has `emojis`. Checked with
  a stand-in Cinder (folder announcements) and a test phone: hidden on join, shown on audiencetest, hidden on polo.
  The emoji shader moved into `assets/glsl/audiencetest/audience-emojis.glsl`.
- 2026-11-17: `pnpm show-qr` draws a **16:9** image (1920x1080: QR left, code large on the right, away from the
  edges): the square one was stretched by Cinder and its code darkened by post.glsl's vignette. Also shown by the new
  `assets/glsl/ableton` folder (the FRAUG talk, fbo 1) on the deck's "Jouez avec nous" slide.


L'appli qui n'apparaît pas, c'est normal. Tant qu'elle est en test, la recherche Google Play ne la montre jamais, même aux testeurs. Un testeur n'y accède que par les liens du canal de test. Voici comment l'installer sur ton téléphone avec le compte batchass06 :

Publier une version sur le canal de test interne. Dans la Play Console : Tester et publier > Tests > Tests internes > Créer une release. Importe l'AAB, puis Enregistrer > Vérifier > Lancer le déploiement. Les tests internes n'ont pas d'examen : la version est disponible en quelques minutes.
Cocher ta liste sur ce canal. Créer la liste « reymenta » (ta capture) ne suffit pas. Dans l'onglet Testeurs du même canal, coche la case de la liste puis clique sur Enregistrer. Chaque canal a sa propre sélection de testeurs : c'est l'étape qu'on oublie le plus souvent.
Accepter l'invitation. Dans l'onglet Testeurs, copie le lien « Rejoindre sur le Web ». Ouvre-le connecté avec batchass06 et appuie sur Devenir testeur.
Installer. Passe par le lien de cette page, ou par https://play.google.com/store/apps/details?id=com.videodromm.reymenta. L'appli Play Store du téléphone doit aussi être sur batchass06 (touche l'avatar pour changer de compte).
Si tu vois « Article introuvable », une des étapes 1 à 3 n'est pas encore faite. Attends quelques minutes, vide le cache du Play Store et réessaie.
Si un APK de debug installé par pnpm deploy:android est déjà sur ce téléphone, désinstalle-le d'abord. Il est signé avec une autre clé et bloque l'installation depuis Play.
Les tests internes ne comptent pas pour l'accès à la production. Pour ça, il faut toujours le canal de test fermé : au moins 12 testeurs inscrits pendant 14 jours d'affilée. Tu peux cocher la même liste sur le canal fermé et partager le lien d'inscription de ce canal à tes testeurs.
## Fixed (2026-11-21, the play screen's jam and tab overlapped; the Jam open in rehearsals)
- `.play` scrolls (`overflow-y: auto`) instead of squeezing its children; `.jam` keeps its natural height (`flex: 1 0 auto`: `min-height: 0` let it shrink to nothing and its pads were drawn over the tab); `.tab` doesn't shrink and is at most 720 px wide, centred (its SVG rows scaled to the width were huge on a desktop). Checked in headless Chrome at 832×626 (jam + drums track + tab). Version 6.11.21.1.
- Start-Dev (both scripts) starts the audience server with `JAM_OPEN=1` (rehearsals until the event), `-JamClosed` / `--jam-closed` to keep it closed; the organiser still opens it with `POST /admin/jam/on` at the event.
- 2026-11-21 (6.11.21.2): **the show's visuals behind the jam, rendered on the phones** (no video stream, no audio stream: the user, 2026-11-21). Jam phones send `{t:"vis",on}`; the server (`sendVis` in `main.ts`, called with `sendTab`) sends the playing folder's shader once per folder (`{t:"shader",f,code}`, `src/server/phoneShader.ts`: the first fbo*.json whose texture is the audio or nothing, assembled like the WebApp's GLSL pane: `#version 300 es`, precision, `assets/shadertoy.vd` adapted to WebGL2, `formatShader`'s rewrites; "" for a folder of images/videos/slides) and the tab clock. `web/src/jam/VisBackground.tsx` (lazy): full-screen canvas under the jam (`.jam-vis`, opacity 0.45), a third of the resolution, 30 fps, nothing while hidden; `iTime` = song seconds from the clock (extrapolated), `iBeat`/`iBar`/`iBpm`, `iFreq0..3` made from the beat (no audio reaches the audience server), Cinder's defaults (`iWeight0` 1, `iColor`...), every sampler a dark 1×1 texture; no shader or a compile error → an ambient shader in the phone's hue. Tests 86/86 (`test/phoneshader.test.ts`: engulfing gets its fbo0 shader, ableton none, unsafe names refused). Checked in headless Chrome (SwiftShader) at phone size with a fake WebApp clock on `engulfing`: the descent renders behind the pads, no compile error. Not tried on a phone GPU yet.
- 2026-11-21 (6.11.21.3): **Ableton Link installed on the Acer** and on by default: Start-Dev runs the audience server with `LINK=1` (and `JAM_OPEN=1`); `/status` shows `link: {tempo, beat, playing, peers}`. `@ktamas77/abletonlink` 1.2.3 (optional) needed three fixes to build on Windows with Visual Studio 2026: (1) `pnpm add`/`pnpm install` here must use `--ignore-workspace` (pnpm 10.14 fails with "reading 'manifest'" on a pnpm-workspace.yaml without packages); build permission for pnpm 10 in package.json `pnpm.onlyBuiltDependencies` (pnpm 11 reads `allowBuilds` in pnpm-workspace.yaml); (2) `pnpm.overrides` `node-addon-api: 8.0.0` (8.9 doesn't compile in the module's C++14 mode); (3) `patches/@ktamas77__abletonlink@1.2.3.patch` (`pnpm.patchedDependencies`): its binding.gyp defined `LINK_PLATFORM_MACOSX=1` on every OS. node-gyp: the one bundled with Node 22.16 (11.0) doesn't find VS 2026; built with `npx node-gyp@latest rebuild` in the module's folder (no `node-gyp` on PATH, so pnpm's install script fails: after a reinstall, rebuild that way, or `npm i -g node-gyp`). Symptom when that step was skipped (the Dell, 2026-12-10): "Ableton Link not available ... abletonlink.node is not a valid Win32 application": the npm package ships the author's macOS build in `build/Release`, and pnpm hides the failed install script (optional dependency); `npx node-gyp@latest rebuild` in `node_modules/.pnpm/@ktamas77+abletonlink@1.2.3_*/node_modules/@ktamas77/abletonlink` fixes it. Checked: the module joins the session (tempo 120, 0 peers without Live).
- 2026-11-25 (6.11.25.1): **"audience ended" on the Mac.** pnpm 11 (Mac) runs `pnpm install` before `pnpm run`, and it
  failed: (1) pnpm 11 ignores package.json `"pnpm"` (overrides, patchedDependencies, onlyBuiltDependencies): they're now
  also in `pnpm-workspace.yaml` (pnpm 10.14 on the Acer still needs package.json's: a workspace file without
  `packages` gives it no settings), so both places, same values; (2) the real cause: **lockfiles aren't synced**
  (`.stignore-shared`), and the Mac's was from 2026-11-21, before the Link module. On a machine where pnpm says the
  lockfile doesn't match: take it from git (`git fetch`, `git checkout origin/main -- pnpm-lock.yaml`: safe, the file
  isn't synced), then `pnpm install`.
- 2026-11-26 (6.11.26.1): **avatars.** The user's round drawings on black paper (batchass, scans in
  `C:\repos\import\avatars`) cleaned by `tools/avatars.py` (Python + Pillow + numpy): paper = the most common
  colour among the darker pixels (the ink is lighter; black scanner margins left out), alpha from the colour
  distance, grain blurred, specks removed, the drawing = the main blob + the big ones near the centre, square
  crop, soft round edge, paper unmixed from the colours. Skipped: smaller copies, identical rescans (the numbered
  files duplicating an img/fox scan), `img042` (too faint), `Scan10049` (photo of the whole page). Output
  `assets/avatars/` (512 px webp, `atlas.png` 16×16 cells of 256 px for Cinder, `avatars.json`, README with the
  GLSL lookup); `--publish` copies 256 px versions into `web/public/avatars` (shipped with the page and the app)
  and writes `src/room/avatarCount.ts`. `src/room/avatars.ts`: `avatarFor(id, taken)` = from the phone id like
  the name, skipping avatars already taken in the room; sent in `welcome` (`avatar`, optional), shown next to
  the name in the phone header (glow in the phone's hue). Not sent to Cinder yet (iAud all used: comes with
  the per-phone data texture).
- 2026-11-26 (6.11.26.2): **Workshop and page touches.** The Workshop's home menu has the WebApp's icons
  (`lucide-react` 0.456.0, the WebApp's version: ListMusic, Disc3, Guitar, Sparkles, Workflow, CircleHelp, Download;
  Gauge for the tuner, Users for the artists: no WebApp equivalent). The catalogue line says "local network" or
  "online" instead of the address (`./api/library/` = the audience server's copy, through the dev server's proxy: kept,
  it's what the LAN page and the app on the show Wi-Fi read without internet). The page's "Android app" button became
  "Test the Android app": a mailto to batchass06@gmail.com (subject + body asking for the tester's Google account),
  since Play's search never shows an app in internal test. The Hydra starter sketch is commented line by line
  (+ a soft circle, feedback trails, a microphone hint). Tests 86/87: `core.test.ts` fails because the WebApp's
  `songGrid.ts` changed (run `pnpm sync-core`); not from these changes.
  Jam with no sound: TSWebsocketServer wasn't running (`/status` `cinder: false`), so the Jam's MIDI was dropped;
  started, a scripted phone's Bass pad reached "Default App Loopback (B)" (note on/off, A1, channel 1).
- 2026-11-26 (6.11.26.3): **an "Accueil / Home" button on every page.** The Show and the Jam have it first in the top
  bar (`goHome` in `App.tsx`: leaves the jam and the tab view, stops the sensors, closes the connection, clears the
  room state, back to the start screen); the Workshop's "Show" button became the same "Accueil / Home". Clicked
  through in headless Edge (start → Jam → Home → Workshop → Home); the server's `/status` drops the phone.
- 2026-11-26 (6.11.26.4): **the FRAUG page and the online Jam.**
  - `web/public/fraug/` = https://live.videodromm.com/fraug/ (static, French, no app code): the French Riviera
    Ableton User Group meeting (not "Côte d'Azur"), Friday 18 December 2026 18h, Cyberkiosc, rue de l'Hôtel Dieu (sous la Mairie), 06560
    Valbonne, free entry; programme (Live 13, the .als, sets from code, the Reymenta jam), the Facebook group
    (`groups/french.riviera.ableton`, public, the one Ableton knows; the 23-member group points to it), `fraug.ics`
    (18h-21h: the end time is a guess), Open Graph tags + `og.png` 1200x630 (`python tools/fraug-og.py`, from
    `web/public/logo.png`), schema.org Event. **The Facebook event's address goes in the page's `FB_EVENT` constant**
    (its button stays hidden until then). `staticwebapp.config.json`: `/fraug` redirects to `/fraug/`, `/fraug/*`
    out of the SPA fallback, `.ics` served as text/calendar. Under `pnpm dev` open `/fraug/index.html` (Vite serves
    public folders by exact path only).
  - **Online Jam** (`web/src/jam/online/`, `?jam=online[&room=<code>]`, start screen button; the FRAUG page links
    room `fraug`): up to 5 players at home, no server in the middle. `api/jamjoin` (SWA function, same token code as
    `/api/join`) gives a 1-hour token for hub `jamonline`, group `jam-<room>` (send + join only) and the server's
    clock; refused while the show window is on (`SHOW_OPEN_FROM..UNTIL`, also `JAM_ONLINE=off`). The audience server
    runs the same function for `pnpm dev` (`src/server/jamJoin.ts`, Vite proxies `/api/jamjoin`). Each page runs the
    show's `Jam` class (`onlineRoom.ts`), puts every note on one shared sixteenth grid at least 150 ms ahead (the
    internet's delay hides inside it), sends it to the group and plays the whole room on its own Web Audio synth
    (`synth.ts`: synthesized drums, saw bass with drive, keys, square lead, echo + reverb sends; nothing to
    download). The JamView screen is reused as is. Presence every 8 s (5-player cap kept by the pages: Web PubSub can't
    count a group), the sender = Web PubSub's `fromUserId`, everything from a peer validated (`parsePeerMessage`).
    Quota: the Free tier counts outbound bytes (2 KB units, 20,000 a day) once per receiver; compact wire format
    (~145 bytes a note with Azure's envelope): a busy full room (5 players, 2 notes/s each) is ~10,000 units an hour,
    so about two such hours a day. Tests `test/onlinejam.test.ts` (6). **Checked through the real Azure resource**
    with two headless Edge pages: presence both ways, a Bass pad on page A started the same oscillators on page B,
    both scheduled ahead of their clock. Not tried on phones or by ear yet.
- 2026-11-26 (6.11.26.5): **the online Jam's protection** (the Free tiers can't cost money, they stop at their limits:
  what's protected is the Web PubSub resource the show shares). `api/jamjoin`: Cloudflare Turnstile when
  `TURNSTILE_SECRET` is set (the lobby runs the widget like the show page), at most 6 tokens per address per 10 min
  (function memory, best effort), closed the **whole show day from 00:00 UTC** (the Free tier's daily message count
  restarts then) to `SHOW_OPEN_UNTIL`, and no token lasts into that window. The audience server closes every
  `jamonline` connection on `POST /admin/open` (`closeHub` in `src/cloud/wps.ts`). Pages: a send budget (12 a second,
  24 at once; note offs never blocked) and a flood guard (a peer over 40 note messages in 2 s is muted on that page,
  shown "muted"; its note offs still end its notes). Tests 9 in `onlinejam.test.ts`; two headless pages through Azure
  again after the change.
- 2026-11-26 (6.11.26.6): **roles in the online Jam: 🎹 Music, 🌀 Visuals, ⌨ Strudel** (tabs in the room; presence
  carries the role, the player list shows it).
  - Visuals: Hydra code (starter in `starters.ts`, commented, FR/EN) sent to the room; the latest sent wins and
    becomes everyone's background, driven by the room's notes (`room.kick`, `room.snare`, `room.hat`, `room.bass`,
    `room.keys`, `room.lead`, `room.any`, 0..1, posted to the frame when each note sounds). A "visuals shown/hidden"
    toggle per page.
  - Strudel: each player's part (one `$:` line per pattern), every page plays all parts together on the room's bar
    line (`toNextBar`, cps = bpm/240); `setcps`/`setcpm` lines are overridden by the room's tempo. "Remove my part".
    **strudel-flow** opens inside the Strudel tab (app.videodromm.com); its new **"Send to jam"** button (in its
    code panel, only when embedded: `src/components/editor/pattern-panel.tsx` in `strudel-flow` and `videodromm-swa`)
    posts the code to the page, accepted from that origin only (and localhost:5174), tempo lines stripped, then sent
    with "Send to the room".
  - **Others' code runs only in sandboxed frames**: `web/public/sandbox/hydra.html` and `strudel.html`, loaded in
    `<iframe sandbox="allow-scripts">` (opaque origin: no access to the page, its storage or the room's connection;
    checked: SecurityError from the parent), hydra-synth 1.4.0 and @strudel/web 1.3.0 from jsDelivr with SRI hashes
    (identical to the node_modules copies). The Strudel frame shows a "🔊 Strudel" button when audio needs a tap in
    it. Code messages: 4,000 characters at most, one every 2 s per player, counted by the flood guard; newcomers get
    the playing code from its authors (`greet`).
  - Tests 11 in `onlinejam.test.ts`. **Checked through Azure** with two headless Edge pages: A's Hydra code ran in B's
    sandbox ("ok"), A's Strudel part played in B's ("playing"), roles shown. Not heard or seen on phones yet;
    strudel-flow's "Send to jam" works only once videodromm-swa is deployed (not tried yet).
- 2026-11-26: committed and pushed (reymenta ce37754, strudel-flow b2e3443, videodromm-swa c6a8542, root c14c3fb); both
  SWAs deployed (live.videodromm.com/fraug/ and /sandbox/ online, `/api/jamjoin` answers `captcha` without a Turnstile
  token: the check is on in production; app.videodromm.com has the drum patch and "Send to jam"). **Release AAB
  6.11.26.6 (versionCode 6112606)** built for the internal test (`android/app/build/outputs/bundle/release/`),
  uploaded by hand in the Play Console. The user's phone keeps a debug build (6.11.26.6, its data kept) for now: it
  must be uninstalled before installing from Play.
- 2026-11-26 (6.11.26.7): **fixes from the first try on a phone.** (1) Rejoining refused with "Vérification
  anti-robot refusée": `web/src/turnstile.ts` reused its Turnstile widget after the slot it lived in had unmounted
  (the online Jam's lobby), so no token came; it now renders again when the slot changed (`widgetEl`), removing the
  old one. (2) The Strudel tab opens strudel-flow first (the blocks), with "your part" below; the Drums pads point to
  it. strudel-flow got a big **"Send to jam"** button on the canvas (bottom right, embedded only: `SendToJamPanel`):
  the code panel's one sat deep in the Patches popover. Checked: strudel-flow in a 390 px frame, the button posts the
  drum groove's code to the page.
- 2026-11-26 (6.11.26.8): the Strudel frame calls `strudel.initAudio()` itself before playing: superdough's
  AudioWorklets (distort, crush, shape: strudel-flow's Texture node) load there, and @strudel/web only ran it on a
  first click in the frame; with autoplay allowed there was none ("[getTrigger] error: Failed to construct
  'AudioWorkletNode'"). Checked in headless Edge (frame console: "AudioWorklets loaded", no error).
- 2026-11-27 (6.11.27.1): FRAUG page: the group's name is **French Riviera Ableton User Group** (title, Open Graph,
  schema.org, heading, `fraug.ics`); the jam is "collaboratif" (no Reymenta set that night). `og.png` is now the
  Facebook cover's picture (`abletonmeeting/facebook/cover.html`, `node facebook/render-cover.mjs` writes both);
  `tools/fraug-og.py` deleted. Not deployed: the SWA workflow publishes it on push.
- 2026-11-27 (6.11.27.2): FRAUG page and `fraug.ics`: ends at **20h** (SLV, 18h-20h; schema.org `endDate`);
  `og.png` re-rendered with the partners' logos.
- 2026-11-28 (6.11.28.3): `pnpm join-qr` (`scripts/join-qr.mjs`): the LAN phone page (http://<this PC>:5192/, 192.168.* first, virtual adapters skipped) as a QR in the terminal, redrawn when the address changes; `--url` for any address. Start-Dev.ps1's new `qr` pane (top right). For rehearsals: Wi-Fi phones need port 5192 open in the firewall (the Node.js program rules were deleted on 2026-11-28); at the show the phones join through live.videodromm.com (`pnpm show-qr`, Cinder fbo 1).
- 2026-11-28 (6.11.28.5): **the LAN page stuck on "Connexion…"**: `crypto.randomUUID` exists only on secure pages, and
  http://192.168.x.x:5192 isn't one, so `phoneId()` threw (USB/localhost and live.videodromm.com were fine).
  `newId()` in `web/src/connection.ts` falls back to `getRandomValues`. Checked in headless Edge through the Wi-Fi address:
  welcome, the Jam's tracks, Link 110 bpm. On that http page the motion sensors stay off (also secure-only): fine for the Jam.
- 2026-11-28 (6.11.28.6): the Jam phone fell back to the track list after a reconnect (screen asleep: no wake lock
  on the http LAN page; a Wi-Fi blip): the server forgets the track on leave. `App.tsx` keeps the chosen track (`jamTrackRef`) and
  sends `jt` again after the welcome. Type-checks; not tried on the phone.
- 2026-11-28 (6.11.28.7): Jam phones unresponsive a few seconds after picking a track: the ableton folder's new fbo 5
  (`glsl/audiencetest/audience_eyes.glsl`) became their background shader. `phoneShader()` now keeps only the folder's own
  shaders (no `/` in shadername): ableton gets the ambient one again. Tests 3/3.
- 2026-11-28 (6.11.28.8): an audio-visual jam: the Jam's track list ends with a **Visuels** section (👆 Piloter l'image =
  the Show's touch pad, 😍 Emojis = big emoji buttons; `JamView` `onVisual`, `App` `jamVisual`, a "Changer" bar; picking one
  sends `jt -1`). Header: "Vous êtes" + the name in one `.who` span (nowrap). Checked in headless Edge at 390 px.
- 2026-11-28 (6.11.28.9): "Capteurs de mouvement non disponibles" stayed on the LAN http page whatever the phone did (motion
  sensors are secure-context only): on http it now says why (`sensorsHttp`), and the warning only shows on the Show and the
  Jam's touch pad, not over the instruments.
- 2026-11-28 (6.11.28.10): the app stayed on "Connexion…": a saved server address that no longer answers (the Acer moved
  from .54 to .34) was kept forever, discovery only ran with none saved. Now a saved address is probed at start (1.5 s) and
  replaced by the server found on the Wi-Fi; `connect()` decides cloud vs LAN again on each attempt (a server found after a
  first tap switches it). Type-checks; not tried on the phone yet.
- 2026-11-28 (6.11.28.11): **the Jam's visuals vote.** jam.json `visuals` = {folder, scenes [{name, weight}]} (ableton: Yeux 5,
  Cercles 6, Constellation 7). Phones on "Piloter l'image" vote (`{t:"jv",s}`, -1 none; kept for a reconnect); `src/jam/visualVote.ts`:
  the most chosen scene wins (a tie keeps the one on screen), its fbo weight fades in over ~1 s and the others go to 0 at once
  (iWeight = 31 + weight, 10 steps a second), only while Cinder plays that folder and someone votes; with no voter left the
  weights are left alone (the operator's faders). State to the Jam phones `{t:"jvs",scenes,votes,cur}`. Phone: `VisualPick` (scene
  buttons with votes, "à l'écran") + `ScenePreview` (an eye or a star map in SVG, following the finger/tilt; the circles keep the
  pad's dot). Tests `test/visualvote.test.ts` 3/3; checked in headless Edge at 390 px. Not seen in Cinder yet.
- 2026-11-28 (6.11.28.12): **avatars instead of emojis.** The phone's 8 emoji buttons became one "Envoyer mon avatar à l'écran"
  (its own drawing; `emo` e 0, same rate limit and `audienceEmojis` gate); the Jam's "Emojis" card is "Mon avatar". `room.ts`: iAud9..15
  = 7 avatar lanes, `laneValue(avatar, count) = (avatar + count/12)/256` (a lane keeps its avatar while copies still rise, then
  frees up; the least busy lane is reused); iAud5 = every tap (room activity). Projector: `assets/glsl/audiencetest/audience-avatar-rise.glsl`
  (the emoji shader's rise, avatar-atlas.png) in every fbo that had audience-emojis (ableton fbo2, audiencetest fbo2, the Reymenta
  folders' fbo8, sky fbo7). Tests 101/101; WebGL2 compile ok; seen in headless Edge. Not seen in Cinder yet.
- 2026-11-28 (6.11.28.13): **8 visual scenes**: jam.json `visuals.sceneUniform` (59 = iPar5, Cinder range 0..2.5, value = scene/10)
  and `scene` per entry: several scenes share an fbo (an ubershader). `visualVote.ts` levels per fbo; between two scenes of the same
  fbo it fades out, sets the scene while dark, fades in; `step()` returns {index, value}. ableton fbo 7 =
  `assets/glsl/audiencetest/audience-scenes.glsl`: 0 Constellation, 1 Vagues, 2 Aurore, 3 Feu d'artifice, 4 Kaléidoscope, 5 Fils (each
  following the first 8 phones' points, the room's tilt/shake/taps and iFreq0; wanderers with no phone). Phone: an SVG preview per
  scene (`hasScenePreview`). Tests 4/4 (vote), shaders compile in WebGL2 and render in headless Edge (SwiftShader). Not seen in Cinder.
- 2026-11-28 (6.11.28.14): header without "Vous êtes" (the name alone, the words as its tooltip).
- 2026-11-29 (6.11.29.1): jam.json on Hijaz Creep (96 bpm, F#, `hijaz` = F# G A# B C# D E, added to the WebApp's
  `scales.ts` and synced with `pnpm sync-core`) and a second drums track, Tabla (ch 11). Tests 102/102; the bass pads come out
  F#1 G1 A#1 B1 C#2 D2 E2 F#2. Restart the audience server (or `POST /admin/jam/reload`) to load it.

- 2026-12-01 (6.12.1.1): `join-qr.mjs` says "Pane too narrow for the QR" (with the URL) when its terminal is narrower than the code, instead of wrapped lines. Start-Dev.ps1 now goes back to the top pane with `focus-pane -t 0` before splitting the QR off (`move-focus up` did nothing at launch: the QR ended up as a sliver at the bottom right).

- 2026-12-01 (6.12.1.2): **brucelane.fr replaces videodromm.com** (`../hosting.md`): the page, the app (native base URL), the online Jam link, show-qr, texts, the FRAUG page (`live.brucelane.fr/fraug/`) and the Workshop's strudel-flow default (`https://flow.brucelane.fr/`) use the new names; `/api/join` and `/api/jamjoin` accept both `live.` origins and the Jam accepts strudel-flow from both, until videodromm.com goes (2027). `web/public/qr.png` and `assets/images/reymenta-qr.png` regenerated for https://live.brucelane.fr. `pnpm sync-core` (WebApp's octave override). Tests 102/102. **Needs a new Android build** for the app to use live.brucelane.fr.
- 2026-12-04 (6.12.4.1): **every musician's part in the Workshop** (the WebApp's Track pane tabs, the user's choices: the
  Workshop only, both playhead sources, landscape with the switches in a menu). `pnpm sync-core` now also copies
  `tabFold.ts`, `drumTab.ts`, `guitarTab.ts` (`CORE_FILES`). `web/src/workshop/PartsView.tsx` (lazy, 5.9 KB gzip), a
  "Parts (every musician)" section of a track: a menu Bass | Drums | Guitar 1 | Guitar 2 | Keys 1 | Keys 2 (whichever
  the tab's `song.tracks` has; the choice kept per track), a guitar tuning (standard / drop D), repeats folded ×N with
  the two levels, 4 bars a row in landscape, 2 in portrait; one lane renderer for all (bass strings with frets in the
  finger colours, drum lines with x/o, ghosts, accents, guitar strings, the keys' piano roll). Playhead: the
  Workshop's Strudel (`onClock`) while it plays, else the PC's song: new **`GET /api/tabclock`** on the audience server
  (`main.ts`: read only, any origin, the `{t:"clock"}` the Show's tab view gets, or null; no room to join), polled
  every second from the library source when it's the audience server (proxied by Vite in dev), used when it plays
  this folder ("● following the PC's song"). Rendered in Node with Pawn Shop Psalm's tab: every part draws, folded,
  the verse's ×3 block shown. Tests 102/102, `tsc` clean, build ok. Debug APK built and installed on the phone (same day, `pnpm deploy:android`, R9WT10B7WAM); not
  looked at on it yet. **Note:** the public library holds only `assets/public/tracks.json`'s folders (Ambivalence, Namaste: no BL
  songs, the user's choice of 2026-11-19), so the BL songs' parts aren't reachable from the Workshop until listed there. Since 2026-12-04 `tracks.json` also
  takes `"setlists": ["bb", ...]` (`live/build-public-library.mjs`: all the songs of `assets/<name>.json`), empty for
  now: the user picks the songs or setlists later.
- 2026-12-04 (6.12.4.2): the online Jam refused with "Vérification anti-robot refusée", in the app and on
  live.brucelane.fr. (1) The app's page is `http://localhost`, a hostname Turnstile refuses: in the app, "Enter room"
  now opens `https://live.brucelane.fr/?jam=online&room=<code>` in the phone's browser (`OnlineJam.tsx`, with a line
  saying so); APK installed. (2) The site: the Turnstile widget (key `0x4AAAAAAGEqbP…`) was made for
  live.videodromm.com; since the move to live.brucelane.fr its hostname must be added in Cloudflare (Turnstile >
  widget > Hostnames: `brucelane.fr`), no deploy needed. Left to the user.
- 2026-12-04 (6.12.4.3): Practice (bass tab on the phone): the "Maintenant / Ensuite" boxes had 3 lines with a note and
  1 without, so the tab below jumped up and down on every note/rest. `NoteBox` now always renders its three lines (a
  non-breaking space when empty, one line each, no wrap) and the count-in line keeps its place (hidden) while playing.
  Tests 102/102, APK installed; not looked at on the phone yet.
- 2026-12-04 (6.12.4.4): **bass sound + small speaker** in the Workshop's player (asked: Namaste's bass inaudible on a
  phone, only the drums: its sine/FM bass sits at 82-98 Hz, below what a phone speaker plays). `strudelEngine.ts`
  `setBassSound()` / `bassSound()` (kept in localStorage `ws:bassSound`): every event tagged `.color("bass")` gets the
  chosen voice (the patch's own, Synth = saw + resonant low-pass + filter envelope, Acid, Square, Reese; the patch's
  sound keys dropped first) with cutoff/resonance, and "small speaker" = an octave up + drive (at least 1.6). Done by
  appending `.withValue(globalThis.__wsBass)` to what's evaluated (only when a setting is on), re-evaluated at once
  while playing; the patch text, tab and exports are unchanged (queryHaps doesn't use it). `BassSoundRow.tsx` in the
  Strudel section and Practice (not in step mode). Checked in Node on Namaste's patch: bass e2 -> 52 with the saw and
  filter, drums untouched. Tests 102/102, build ok, APK installed; live.brucelane.fr gets it on the next push to main.
- 2026-12-04 (6.12.4.5): the user still heard **no bass on the phone** (Namaste): the Workshop player's default bass is now
  **Synth** (saw + resonant low-pass, cutoff 900, resonance 8), and the **small speaker** starts on for a touch screen
  (`(pointer: coarse)`); new storage key `ws:bassSound:v2`, so a setting saved before gets the new default once. Tests
  102/102. APK installed the same day: **the user hears the bass now** on the phone. live.brucelane.fr after the next push.
- 2026-12-05 (6.12.5.1): **from the WebApp** (the user's picks; no mix sliders here):
  - **The mix line**: patches saved from the WebApp can carry `mix({ bass: 0.8 }, { mute: ['gtr'] })` above their last
    `stack(`. `pnpm sync-core` now also copies `strudelMixCode.ts` (split out of the WebApp's strudelMix.ts the same
    day, no store). `strudelEngine.ts`: `mix` is a no-op on globalThis (the line would otherwise stop the patch), and a
    patch with a line plays at its levels (`withMix`: the stack renamed `mixSt(`, same length, each part's postgain x its
    level, mute/solo). `test/mixline.test.ts`: the line through Strudel's transpiler in Node, bd muted 0, bass 0.8.
  - **Parts view**: tap a bar = play the track's patch from there (or seek while it plays); **Loop** list of the tab's
    sections (engine `setLoopSection`: Strudel `ribbon()`, `cycle()` maps back to the song's bar, the bars looping
    tinted); **Size** (auto / 3 / 2 / 1 bars a row, `ws:partsSize`); the playhead follows the engine even with the
    Strudel section closed (polled 4 times a second).
  - **Play through** on a setlist screen (`playThrough.ts`, module state: goes on across screens): the entries with a
    patch in my library, one after the other; the engine's new `ended` flag (a full track reaching its end, not a Stop)
    starts the next; **Random** (each once, then a new round, `ws:ptRandom`), Next, Stop, a ▶ per entry to start there;
    a patch that fails to evaluate is skipped; a Stop anywhere or another owner (practice, drums) ends it. Patches that
    loop forever never end (Next).
  - Tests 103/103, tsc clean. Not tried on the phone by hand.
- 2026-12-05 (6.12.5.2): the user on the Android app: **"an1xVoice is not defined"** (the public library's
  amenfurnace is an older hardware version of its patch: `an1xVoice()`, `.srvmidi()`). `strudelEngine.ts`: do-nothing
  `an1xVoice`, `sh4dVoice`, their `...Forget`, `trackSamples` on globalThis, `.srvmidi()` / `.vis()` on Pattern: those
  parts play on the phone's own sound (`test/hardwarepatch.test.ts` evaluates that patch). The public copy is stale:
  `live/build-public-library.mjs` would refresh it from the folder's current (plain) patch. Asked the same day:
  **a ▶ at the top of a track** (`SongBar.tsx`, sticky: the whole song from bar 1, ■, the bar) **with M / S per
  instrument** (the parts of the patch's last stack; no sliders). The engine now runs every patch's last stack through
  `mixSt` (not only with a mix line): the gain is read when the notes are queried (mix line levels/mutes + the live
  Mute/Solo, a live solo replacing the line's), so a tap acts at once; the practice pattern (`playRaw`) isn't mixed.
  The song bar loads the Strudel chunk with a track that has a patch, and feeds the bass tab's clock while it plays.
- 2026-12-06 (6.12.6.1-6.12.6.3): **the WebApp's bass octave shift** (`pnpm sync-core`): the Track pane now moves a
  converted bass line (Live's audio-to-MIDI writes it an octave or two high) onto the low string and saves the shift
  as `TabData.octave`; `tabEdit.ts` (`refresh`, `fretted`) and `PartsView.tsx` fret with core `fretTabData` (the saved
  shift, else the same auto fit), `validateTab` keeps `octave` and the edits' `octave`/`base`, a tab made here is
  `octave: 0` and `setNote` writes the key as played whatever the shift (`base` = the shift). **The Riff screen**
  (the user: "a piano roll / tablature / drums, live and offline, to write a one measure lick/riff/drum part, a +
  button adding a measure with the first measure's notes copied; saved in a setlist/track of their own, not BR, RM,
  BA, ZE"): `web/src/workshop/riff.ts` (pure: `Riff` = bpm, bars (1-16), tuning, bass notes with strings, keys notes
  (chords), keys sound, a DrumTab; `addRiffBar` copies bar 1 to the end, `setBass` one note at a time, `toggleKey`,
  `riffCode` = `setcpm(bpm/4)` + `stack(note("<[bar] [bar]>")...)` per lane, the bass `.color("bass")` so the
  Workshop's bass sound applies, drums through `drumExpression`; `RESERVED_PROJECTS` BR RM BA ZE BL SO (BL and SO
  added: also the artists'), `validateRiff`) and `RiffScreen.tsx` (lazy: Bass | Keys | Drums, a fret row 0-12 with
  6-9 and 10-12 dimmer (the user plays 0-5, sometimes up to 9), lengths, 24-key piano roll with octave buttons and a
  sound, kits; Play loops it with `playRaw` (owner `riff`, restarted on each edit while playing), a playhead; the
  draft kept in localStorage `ws:riffDraft`; Save = title + one of my setlists whose project isn't reserved, or a new
  one with a project). `library.ts`: `riffs: {<folder>: Riff}` (validated, saved, exported, merged with the track),
  `addSetlist(lib, title, project)`, `ownSetlists`, `saveRiff` (a track, its bass tab, drum tab, patch and riff;
  saved again = the same track). Opened from the Workshop menu (first entry), the start screen ("Write a riff",
  `Workshop start="riff"`) and a riff's track ("Edit the riff"). Works offline and on the show Wi-Fi alike (all on
  the phone). Tests `test/riff.test.ts` (4, the patch through Strudel's transpiler and queried) + workshop (+1),
  109/109; clicked through in headless Edge at 390 px (frets, +, play with the playhead, BR refused, saved, Edit the
  riff), no errors. Not tried on the phone or by ear yet. The same day: debug APK installed on the phone
  (`pnpm deploy:android`) and the release AAB built (versionCode 6120603, `android/app/build/outputs/bundle/release/`),
  not uploaded to Play yet.
- 2026-12-06 (6.12.6.4), after the first real online Jam (3 phones in one room, notes heard on all, debug APK on the
  Galaxy A10 and A53 over wireless adb): (1) **the room's track** (`web/src/jam/online/RoomSong.tsx`): anyone picks a
  public library track for the whole room, "▶ for the whole room" starts it on every page at the same bar line of the
  shared clock (`songStart`: 2.5 s ahead, on a bar line so the pads' grid matches), "■ Stop for all"; a late page joins
  at the next bar (`songJoin`); each page shows every part's tab (the Workshop's PartsView, playhead from the shared
  clock) and the bass sound row, and plays the patch with the Workshop's engine (owner `room`). Only the folder
  travels (peer message `t: 'tr'`, latest `v` wins, greeted to newcomers by anyone); the pads follow the track's
  tempo and key (`followTrack`, `trackScale`: "phrygian dominant" -> phrygian, hijaz/bayati/saba -> phrygian...).
  (2) Drums: strudel-flow under the drum pads (its "Send to jam" lands below, sent as the player's Strudel part); the
  hint button to the Strudel role kept. (3) **Sync**: `api/jamjoin?ping=1` -> `{now}`; each page pings 5 times at
  entry and once a minute, keeping the fastest answer (`bestOffset`) instead of the token answer alone (a cold start
  skewed it); the synth subtracts the browser's `outputLatency`/`baseLatency`. (4) The Riff screen: an edit while it
  plays goes in without restarting from bar 1 (`updateRaw`). Tests 112/112 (+3 onlinejam); room clicked through in
  headless Edge with a fake Web PubSub (pick, countdown, bar 2 with the playhead, stop, strudel-flow under drums).
  Needs the push (SWA deploys the page and the API) before phones get it; not tried with real phones yet.
- 2026-12-06 (6.12.6.5): `android.ps1` at the repo root: installs the built debug APK on phones over wireless adb and
  starts the app (`.\android.ps1 <ip:port> ...`; no argument = every phone adb lists; `-Pair <ip:port> -Code <code>`
  pairs a phone never paired with this PC first). The debug APK with the room's track and the Riff fix installed on
  the Galaxy A10 (192.168.1.127) and A53 (192.168.1.29); a third phone (another Galaxy A10, 192.168.1.156) paired by the user and installed the same day.
- 2026-12-06 (6.12.6.6): the online Jam's room code is **"fraug" by default** (a `?room=` link still wins; the last
  room entered no longer does).
- 2026-12-06 (6.12.6.6): `android.ps1` also builds: `-Build` (web build + cap sync + debug APK, then installed on
  every phone adb lists, or the IP:ports given; USB serials too), `-Release` (the signed AAB for Play, nothing
  installed), `-NoWeb`; gradle gets one retry (its first run after a web build failed twice that day, then passed when
  run again). Release AAB 6.12.6.6 built (versionCode 6120606) and uploaded to Play by the user the same day.
- 2026-12-07 (6.12.7.1): **the Parts view no longer pulls the page up** (online Jam on live.brucelane.fr: each row change
  scrolled back to the tab while the buttons below it were being used). `PartsView.tsx` follows the playing row only
  when the row that was playing is at least half on screen (IntersectionObserver on the rows; at the start, the new
  row): scrolled away = the page stays put; watching the tab = it follows, the jump back on a repeat included. Same
  in the Workshop's track screen. tsc clean, tests 112/112; not tried on a phone yet. live.brucelane.fr after the push.
- 2026-12-08 (6.12.8.1): **the Korg nanoPAD** (the user: finger drumming on its pads in the jams and the Workshop, its
  X-Y pad a low/high pass on the Strudel/synth parts; when it's on the Acer or the Mac). Read by the page through
  **Web MIDI** (`web/src/nanopad.ts`: Chrome/Edge, localhost or https only; scene 1 = `assets/hardware/nanoPAD.json`:
  pads 36 38 40 42 44 46 / 39 48 45 43 51 49, X-Y CC 42 x, 43 y, 44 touch). TSWebsocketServer must not open it
  (Windows: one owner per port). **Jams** (`JamView.tsx` `useNanoJam`, show and online): on a drums track a hit plays
  the pad with the same GM note (state `pn`), else by position, with its velocity, lit on screen; the X-Y pad sends
  the new `{t:"jx",x,y}` (15/s at most, neutral x 0 / y 1 when the finger lifts) -> `Jam.xy()` = the knobs of the
  track marked `"xy": true` (jam.json "Filtre général" CC 26/27; the online jam's new "Filter" track, ch 16 CC 26/27 =
  a high-pass + low-pass on bass, keys and lead in `synth.ts`, drums untouched), whatever the player's own track.
  **Workshop** (`NanoDrums.tsx` on the track screen and the Riff screen): pads play the kit (`lib.drums` kit, else the
  patch's most used `.bank()`, else TR909; GM -> bd sd rim hh oh cp lt mt ht rd cr) at once through `superdough`, kit
  preloaded; X-Y = `setXYFilter` -> `.withValue(globalThis.__wsXY)` on every evaluation (`xyFilter.ts`: hcutoff /
  cutoff on non-drum notes, read at query time, a part's own lower cutoff kept). A MIDI event isn't a tap: the page
  says "tap once for sound" while the audio sleeps. Tests `test/nanopad.test.ts` (7, one through Strudel's
  transpiler), 119 in all; tsc, build. Not covered: the online jam's other players' Strudel frames (sandboxed).
  Tried by the user in the Workshop on the Acer: the pads play. Drums playing on their own = the nanoPAD's **HOLD**
  button left on, not the page. Also fixed: a hit while the audio still slept (no tap yet) was queued and played with
  all the others at the first tap; `fingerDrum` now drops it and the line says "tap once for sound".
- 2026-12-08 (6.12.8.2): online Jam, "a kick on the nanoPAD plays a kick + an open hat": the user's nanoPAD itself fires
  its bottom-right pad (46) softly (velocity 24-36) ~250 ms after a hit on another pad (crosstalk, seen in
  `logssync/nanopad-acer.txt`). `nanopad.ts` `ghostFilter`: a hit under 48 within 400 ms of a 1.5x harder hit on
  another pad is dropped with its note off (every screen). The nanoPAD lines show the last note received ("♪ 36",
  "46 ✕" = a ghost dropped). The jam's pad path checked with the capture's sequence through `OnlineRoom` (plays each
  hit). Tests 120/120. "Then nothing" after the first hit not reproduced in Node: to watch with the ♪ line.
- 2026-12-08 (6.12.8.3): **a drum tab replaces strudel-flow in the online Jam** (the user: strudel-flow stays a separate
  Workshop menu item, "Grooves (strudel-flow)", not linked to the jams). Under the drum pads, `web/src/jam/online/DrumGrid.tsx`
  (lazy): 16 steps x 11 sounds (named FR/EN, a sound the kit lacks dimmed), 1-4 bars ("+" copies bar 1), drum machine,
  clear; "Send to the room" = the player's Strudel part (`$: ` + the Workshop's `drumExpression`), so it plays on every
  page on the room's bar line at the room's tempo; a playhead from the shared clock while it plays; the draft kept
  (`reymenta:jamdrums`). The Strudel role lost its strudel-flow frame (typed code only) and the page no longer accepts
  strudel-flow's "Send to jam" messages. Tests 121/121, tsc clean. Not clicked through in a browser yet.
- 2026-12-11 (6.12.11.1, on the Dell): **"Tab basse" and "Accordeur" no longer on every room screen** (the user: useless on
  several). The server tells the phones whether the playing track has a bass tab (`{t:"hastab",on}` with the welcome and
  when the followed folder changes, `updateHasTab()` in `main.ts`); the header's Bass tab button shows only then, and not
  on the Jam's visual roles (still shown while the tab is open, to close it). The tuner left the Show/Jam header (phones
  play pads, no instrument to tune); it stays in the Workshop. Tests 121/121, tsc clean; not tried on a phone. Also:
  TSWebsocketServer 6.12.11.1 now broadcasts Live's clock (`{"event":"clock"}`, Link + song position,
  `../studies/time-sync.md`): the audience server reads it instead of its own Link peer since 6.12.11.2 (below).
- 2026-12-11 (6.12.11.2, on the Dell): **Live's beat from TSWebsocketServer's clock instead of this server's own Link.**
  `src/server/liveClock.ts`: `parseLiveClock()` reads the relayed `{"event":"clock","from":"live"}` (TSWebsocketServer
  6.12.11.1: its Link peer + Live's song position, beat 0 = Live's bar 1), `LiveClock` keeps the last one (extrapolated,
  gone after 5 s). `main.ts`: the Jam's beat grid and pulse use it (Live's bar lines), else the own Link (LINK=1);
  the tab follows Live's **song bar** (`tabFollow.receiveLink(st, true)`: bar = beat / beats per bar + 1, no more "Live's
  start = bar 1"); a **stopped Cinder no longer holds the tab while Live plays** (Cinder playing still wins);
  `/status` has `liveClock`. Start-Dev (both scripts) no longer sets `LINK=1`: one Link peer on the show PC (`link.ts`
  stays, for `LINK=1` by hand when TSWebsocketServer's clock is off). Test in `test/tabfollow.test.ts` (122/122). Not
  tried with Live.
- 2026-12-11 (6.12.11.3, on the Dell): **the jam phones' visuals follow Live's beat.** The Jam's pulse (`jbeat`, once a
  second) carries `l: 1` when its beat is Live's (TSWebsocketServer's clock, or the own Link). `VisBackground.tsx`
  `songAt()`: the song's tab clock while it plays (Cinder's song, or Live at its bar once a folder is known), else a
  fresh Live pulse (under 3 s: iTime/iBeat/iBar/iBpm from Live's beat and tempo, even with no folder known), else the
  stopped tab clock, else the free 120 bpm clock as before. Tests 122/122 (jam test updated for `l`). Not tried with
  Live or on a phone.
- 2026-12-13 (6.12.13.1): **one room, every tool per instrument** (the user: "too many menus, Riff twice; join the show
  only shows parts of the jams; each role gets all the features; options depending on Live and the show; each person
  picks their own animation, no vote"). Not tried on real phones or in Cinder/Live yet.
  - Start screen: **Join** + **Workshop** only. Join opens the show's room (the app, a LAN page, the QR's link, or the
    show window open on live.brucelane.fr: `/api/join` asked once at start, a 403 "closed" or 503 = online) or the
    online jam's lobby (whose "closed during the show" now has a "Join the room" button). "Write a riff" left the start
    screen (the Workshop's menu keeps it).
  - The Show and the Jam are one room (`App.tsx`): the list = the instruments (`JamView`) then **My animation** and
    **My avatar**. An instrument opens on tabs: **Play** (pads, clips, knobs) | **Riff** | **Song** (the playing track's
    bass tab, when it has one; the header's Bass tab button is gone). The online room uses the same list (Visuals =
    Hydra, Code = Strudel as roles; its role tabs and `DrumGrid.tsx` removed).
  - **Riff tab** (`web/src/jam/RoomRiff.tsx`): the Workshop's editor, split out as `workshop/RiffGrid.tsx` (RiffScreen
    uses it too): notes tracks get Tab + Piano roll, drums the grid, up to 4 bars, the draft kept per instrument. Show's
    room: `{t:"jr", n:[[step,len,key,vel]], s}` (`riffMidi`, drums as GM keys) -> `Jam.riff()` loops it on the
    player's Live track on the beat's bar lines (Live's clock, else the jam tempo), scheduled 300 ms ahead in `tick()`;
    it keeps playing while the player is on a visual role, ends with another instrument or no notes; the state has
    `mr` (mine loops) and per track `r` (loops). Online: `riffPart` = the player's Strudel part. Phone socket
    `maxPayload` 1024 -> 4096 (a 4-bar riff is up to ~2 KB).
  - **Live / show aware**: the server adds `lv` (TSWebsocketServer's Link clock has a peer) and `sh` (Cinder's transport
    within 8 s, `tabFollow.cinderAlive`) to the jam state, sent again when they change. No Live (and the jam not
    opened by the organiser): no instruments, a line says why; no show: no animation/avatar roles, no avatar strip.
  - **My animation, no vote**: `{t:"ja",k}` (0 none, 1 eye, 2 dot, 3 kaleidoscope; `ANIMS`) -> `room.setAnim`; packed
    into the phone's look x (`lookValue` = (anim + 0.001 + x * 0.998) / 4, safe at the 4 decimals sent to Cinder);
    `audience-scenes.glsl` decodes it (`lookX`, `animOf`) and its new **scene 8 "Chacun"** draws each of the first 8
    phones' own animation at its point; `audience_eyes.glsl` decodes too. jam.json scene `{"name":"Chacun","weight":5,
    "scene":8,"own":true}`: a phone picking an animation counts for that scene (the vote mechanism, unseen), so the
    projector switches to it while Cinder plays `ableton`. Both shaders compile in WebGL2 (`pnpm glsl-check`), not
    seen in Cinder. Per-person Hydra on the projector isn't possible on site (Hydra runs in the phone); online, Hydra
    stays the Visuals role.
  - `vite.config.ts`: `AUDIENCE_PORT` points the dev proxy at another audience server (a test instance next to the
    show). Checked: headless Edge at 390 px against a test server (port 5297, no cloud) and a stand-in
    TSWebsocketServer (Live clock + Cinder transport): start screen, room list, Basse -> Riff -> loop sent and the
    MIDI received, My animation -> Eye; with Live and Cinder gone: the two "not running" lines. Tests 125/125.
- 2026-12-13 (6.12.13.2): **code review of the one room** (fixes): (1) a drum riff over 128 notes (16th hats over 4 bars
  + kick/snare) was refused silently while the phone said "sent": cap 256 notes (`MAX_RIFF_NOTES`), phone socket
  `maxPayload` 8 KB, and the phone checks the count first ("Too many notes"); the online room's Riff tab shows "wait 2 s"
  instead of "sent" when the room refused it. (2) Live relocated back within one loop length: the riff stayed silent
  until the beat caught up; now any jump back over 0.25 beat restarts it from the new beat. (3) Back from a visual role
  to the same instrument cleared the riff; now kept. Also: "Update my loop" goes on from where the old loop was scheduled
  (no notes twice), a note longer than the loop's end is cut at it (it cut the next loop's same note), the Riff tab's
  playhead reads the latest clock, Join waits until the room kind is known, Home sends "no animation". Left: without a
  jam file the `lv`/`sh` flags aren't sent again when they change. Tests 125/125, tsc, build.
- 2026-12-13 (6.12.13.3): **the instruments play without Live** (the user: "even with no show, no Ableton, no Cinder,
  phones should be able to play their instruments"). While the jam isn't open with Live there (`!(on && lv)`), the
  room's pads, knobs, X-Y pad and the Riff tab's loop play on the phone's own Web Audio synth (the online jam's
  `synth.ts`) through `web/src/jam/localPlay.ts` (lazy, 1.6 KB gzip): drums on the synth's kit (GM mapped), notes
  tracks as bass / keys / lead by their octave, knobs by name (filter, drive, release, vibrato, echo, reverb; the X-Y
  track = low/high cut); only that phone hears them; clips (Live's) hidden; a line says "Live isn't running: your notes
  play on this phone" or "the jam isn't open yet". Live taking over stops a local loop. Caveat: Live running **without
  Link** looks like "no Live", so phones would play locally and nothing reaches Live: keep Link on in Live.
  **Hydra's default animation**: the online room's visuals frame always shows; with no code shared (or empty / only
  comments) `sandbox/hydra.html` runs `DEFAULT` (violet voronoi + kaleidoscope with feedback trails: the kick swells a
  disc, the bass bends it, the keys add facets, the hats sparkle); sending an empty editor brings it back for the room.
  The Workshop's Hydra: Run on an empty sketch puts the starter in and runs it. Tests 127/127 (`test/localplay.test.ts`);
  headless Edge: no Live + jam closed, Basse pads enabled and sounding, a riff looped locally and stopped, the default
  Hydra rendered (SwiftShader), no page errors.
- 2026-12-13 (6.12.13.4): **one app with the WebApp's menu: top bar + bottom tabs, and a Song builder** (the user: "if
  Live isn't running or the organiser hasn't opened the jam, a user can build a song, save it in a setlist, global
  play/stop on top with tempo and global settings, tabs at the bottom like the WebApp; ultimate goal: merge Join and
  Workshop"; chosen: sections of riffs, the shell and the song in one round).
  - **Shell** (`web/src/shell/Shell.tsx`, `shell.css`): no start screen any more. Top bar: ▶ plays the song being built
    / ■ stops everything (the engine: song, track, riff; the room's loop on the phone and mine in Live), the song's
    title or what plays, its tempo (− 96 +), ⚙ a settings sheet (language, the bass sound, the room: who I am + Leave,
    the Play Store test link, privacy, version). Bottom tabs: **Room** (the Join card, the show's room or the online
    jam) | **Song** | **Setlists** | **Hydra** (sketches) | **More** (the Workshop menu: riff, tracks, fretboard, tuner,
    grooves, artists, about, data). Every tab stays mounted while hidden (the room keeps its connection, each Workshop
    tab its own stack of screens: `Workshop` props `tab`, `goTab`; `ROOTS`); the last tab is remembered
    (`reymenta:tab`), a show link opens Room. The room's Home button is "Leave"; a local room (no Live) has a
    "🎼 Write a song" button.
  - **Song** (`web/src/workshop/song.ts`, `SongScreen.tsx`, lazy 3 KB gzip): sections (Intro, Couplet, Refrain...:
    name, ×1-16, ↑ ↓ duplicate delete, up to 16), each a riff of 1-4 bars edited with the Riff grid (tab, piano roll,
    drums); tempo, tuning, keys sound and kit are the song's. `flattenSong` = one long riff (≤ 256 bars) ->
    `songCode` (riffCode, the sections in a comment; `partPatterns` now writes repeated bars as `[...]!n`). Saved by
    `saveSong` (library.ts) as a track of mine in one of my setlists (never BR/RM/BA/ZE/BL/SO): bass tab with the
    sections as locators, drum tab, patch, and `songs: {<folder>: Song}` (validated, exported, merged like riffs);
    the track's screen has "Edit the song (sections)" -> the Song tab. The draft is shared by the top bar and the
    editor (`shell/songStore.ts`, localStorage `reymenta:songDraft`); `shell/transport.ts` plays it (`playRaw`,
    owner `song`, edits go in while it plays) and learns about the engine whoever loads it (strudelEngine announces
    itself). The playing section is lit, its playhead in the grid.
  - Fix: Strudel's AudioWorklets (distort/shape: the small speaker's drive) loaded only on the page's first
    *mousedown* (`initAudioOnFirstClick`), so a first play from a tap or a touch failed ("AudioWorklet does not have a
    valid AudioWorkletGlobalScope"); `initEngine` now calls `initAudio()` itself.
  - Tests 130/130 (`test/song.test.ts`: sections, flatten, the patch through Strudel's transpiler bar by bar, save /
    reserved setlist / library round trip). Headless Edge at 390 px: five tabs; Song: a bass note + kick, + Section,
    ▶ in the top bar plays (the playing section lit), tempo +, ■; saved into a new setlist, opened in Setlists with
    "Edit the song"; Hydra and More; the settings sheet; Room: join, local instruments; no page errors. Main bundle
    78.3 KB gzip (75.0 before). Not tried on a phone.
- 2026-12-13 (6.12.13.5): `android.ps1` with no phone given installed nowhere on a phone adb lists only by its mDNS name
  (`adb-<serial>-..._adb-tls-connect._tcp`: the second Galaxy A10 over wireless adb); it now keeps one entry per
  hardware serial (`ro.serialno`), IP:port or USB first. Debug APK 6.12.13.4 installed on both phones (A22 R9WT10B7WAM
  over USB, A10 R58MB3RP0KR over Wi-Fi).
- 2026-12-13 (6.12.13.6): **the Hydra tab was an empty list** on a new library (live.brucelane.fr). The first visit with no
  sketch now writes a starter sketch ("Démarrage" / "Starter") and opens it **running** (`HydraSection` `autoRun`, only
  for that sketch the app wrote itself: imported code still waits for Run). The starter (`hydra.ts starterSketch`) is
  brighter (it was dark enough to vanish under the code: brightness -0.3 dropped, vivid violet, the circle 0.6).
  Headless Edge: the tab opens on it, rendering. Tests 130/130.
- 2026-12-13 (6.12.13.7): **the online jam has one room, "fraug"** until the show (the user: keep it open until Friday 18,
  one room, Free plan). `api/jamjoin`: `JAM_ROOMS` (comma list, default `fraug`, `*` = any) refuses other rooms with
  403 `{rooms}`; the lobby has no room field or "New room" (`ONE_ROOM` in `OnlineJam.tsx`) and goes to the room the
  403 names. The jam already closes by itself from 00:00 UTC on the show day (`SHOW_OPEN_FROM`'s day). Usage is
  watched on the monitor (connections and messages today). Tests in `onlinejam.test.ts` (15).
- 2026-12-13 (6.12.13.8): **the show room without the 6-digit code** (the user: "users connect without the code, just
  Cloudflare"). `api/join`: `SHOW_CODE=none` = no code asked, only the room, the window and Turnstile, which is then
  required (no `TURNSTILE_SECRET` = 503: never wide open); an old QR's `?k=` is ignored. `pnpm show-qr none` = the QR of
  the plain address, centred, no digits. `live/Show-Access.ps1 plan ... -NoCode` sets it; `live/Start-FRAUG.ps1` plans
  that way by default (`-WithCode` for a code again; a rerun re-plans when the code mode differs). Test in
  `join.test.ts` (131/131). Order: push first (the deployed `/api/join` must know "none"), then the plan.
- 2026-12-13 (6.12.13.9): **roles in the top bar, no Setlists tab, the current track's name** (the user: "top bar buttons
  like the WebApp; in Song the user chooses between bass player, drummer, synth player: a contextual display instead of
  a long list of every instrument; Setlists not needed as a tab, use them in Song like the WebApp; the Song title
  replaced with the current track's name"). Top bar: three icon buttons (bass / drums / synth, `shell/role.ts`, kept
  in `reymenta:role`), ▶/■, the title, the tempo (a plain field under 480 px, the song draft's only), ⚙. Tabs: Room |
  Song | Hydra | More (a saved `setlists` tab opens Song). **Song** edits only my role's part (no part switch); a
  "📋 Setlists" button opens the setlists and tracks in the Song tab's own stack. **Room**: the instrument list shows my
  role's tracks (`trackRole`: drums; notes under C3 = bass; other notes and the effects = synth), "All instruments
  (N more)" shows the rest; a jam without my instrument lists them all with a line saying so. **Title**
  (`shell/current.ts`): the track in front (its patch = what ▶ plays), the song draft's title on the Song screen (also
  the screen's header, "Untitled song" while empty), the jam's title in the Room. Headless Edge at 390 px
  (`role-test.cjs` in the session scratchpad): 4 tabs, the bass then drums grid alone, Setlists -> BA live in Rome ->
  namaste named in the top bar, the room with Batterie + Tabla for a drummer, Basse alone for a bassist, all 9 behind
  the button; no page errors. Tests 131/131. Not tried on a phone.
- 2026-12-13 (6.12.13.10): **a track seen from my instrument** (the user, on the phone: "Song still shows every instrument
  vertically; the top bar's instrument changes nothing; as a bass player I want a bassist's view of the track, its
  sections in tabs: the tab or the piano roll or the fretboard or the tuning or the tuner"). `TrackScreen.tsx`: a row of
  tabs by role (kept per role, `ws:trackTab:<role>`): **bass** Tab (view = the whole bass part folded, following the
  song; edit = TabEditor) | Piano roll (the bass line as a roll: PartsView `roll`) | Fretboard | Tuning (tuning, key,
  mode, beats per bar) | Tuner | Practice; **drums** Drum tab | Grid (DrumSection) | nanoPAD; **synth** Synths (Synth 1
  / Synth 2 as buttons: PartsView `only`) | Code (Strudel); then for everyone **Mix** (▶ + Mute / Solo, `SongBar
  showMix`) and **Track** (title, artist, bpm, every musician's parts, Strudel, Hydra, exports, downloads, delete,
  folded as before). The top bar's role switches the tabs at once; its ▶ plays the patch (SongBar keeps the clock and
  shows the bar while it plays, nothing otherwise). PartsView's keys parts are named Synth 1 / 2. Headless Edge at
  360 px (the A10's width): every top-bar button fits, namaste's tabs for each role, ▶ from the top bar (bar 3), no
  page errors.
- 2026-12-13 (6.12.13.11): **the Riff screen merged into the Song tab, the top bar working everywhere** (the user: "why
  select a track to make the top buttons work? The Riff section shows what I want, plus the tabs for each instrument:
  merge it all"). The Song tab = the riff editor + my instrument's tools, tabs by my role (top bar; kept per role,
  `ws:songTool:<role>`): **bass** Tab (the riff grid) | Piano roll (the bass written on a roll: `riff.ts`
  `toggleBassKey` / `bassPlace`, frets 0-5 on the lowest string that has the note, else the lowest fret up to 12) |
  Fretboard | Tuner; **drums** Grid | nanoPAD; **synth** Piano roll | Code (the song's patch, read only). The sections
  show only while writing; the intro only on an empty song; Setlists = 📋 in the title row; the screen's own ▶ went
  (the top bar's). **The Riff screen is gone** (RiffScreen.tsx deleted, its menu entry too): a riff is a song of one
  section; a riff saved before opens as a song (`song.ts` `songFromRiff`: sections of up to 4 bars, "Riff" when it
  fits one) and is saved as one (`saveSong` drops `riffs[folder]`). A track of mine has "✎ Write this song (Song tab)"
  above its tabs. **Top bar**: ▶ plays what is in front (a track: its patch; any other screen: the song being written,
  no longer the last track opened) and is never greyed out (nothing yet: it opens the Song tab); in the **Room**, the
  role buttons open that instrument when another kind is open (`JamView`: `jt` with my role's first track, else the
  list). Tests 133/133 (`song.test.ts`: songFromRiff, the bass roll). Headless Edge at 360 px: ▶ from More opens Song,
  each role's tools, a roll note shown on the tab (fret 2 on D), Code, ▶ plays; the room goes Basse → Batterie →
  Synthé 1 from the top bar; no page errors. Not tried on a phone.
- 2026-12-13 (6.12.13.12): **a top-bar instrument goes straight into the track** (the user: "a click on an instrument
  should go directly into the track, a new one or the last edited, saved in localStorage"). `shell/role.ts` `pickRole`
  (every tap, even on the instrument already picked) + `subscribeRolePick`: the shell opens the Song tab (inside a
  joined room it stays there: the room switches instrument), the Workshop's Song stack goes back to the song being
  written unless a track or the song is already in front (setlists and lists close), and the Song screen opens on the
  part's writing tab. The song is the draft kept in `reymenta:songDraft` (a new one when there is none). Headless Edge
  at 360 px: from More (drums: Grille, 11 rows), from the Setlists list (bass: Tablature, 4 strings), from the Room not
  joined (synth: Piano roll, 24 keys); no page errors. Also: `live/Show-Access.ps1 plan -NoCode` run for 18 December
  17:30-22:00 (SHOW_CODE none, SHOW_FORCE removed): `/api/join` kept answering as if open for 5+ minutes (a removed
  setting doesn't restart the API) until a setting was written; `Set-Swa` now deletes first and always writes
  `SETTINGS_REV` last.
- 2026-12-13 (6.12.13.13): **visuals in the top bar, the More menu as tabs** (the user: "as for music, visuals should
  have their icons (Hydra, eyes...); remove Hydra, tuner, fretboard from the bottom tabs (they're found elsewhere) and
  put the rest of the More menu there"). Top bar: bass | drums | synth, a separator, then ✨ Hydra | 👁 my animation |
  🙂 my avatar (`shell/role.ts` `VisualRole`, `pickVisual`: a listener returns true when a room takes the pick).
  Hydra: the online room's Visuals role when in it, else the Hydra sketches (`hydra` stays a shell tab, out of the
  bottom bar); my animation / my avatar: the show room's roles while the show runs (`App` opens them; picked before
  joining or before the show, they open once it does), else the Room tab. An instrument tap in a room leaves the
  visual role and opens that instrument (`JamView pickOnMount`; `openMine` on every tap, not only on a role change).
  The lit button is the visual while what it opened is in front, else the instrument; leaving a room clears it.
  Bottom tabs: Room | Song | Library (tracks) | Grooves | About | Data (About = the about text, then the artists:
  one tab, the user's ask; the library counts and the catalogue line moved under Data); the More menu screen is gone
  (`WS_TABS`; a saved `more` tab opens Song, `artists` opens About). Under
  480 px the title has its own line under the buttons (six buttons left it 23 px). Headless Edge at 360 px with a
  stand-in TSWebsocketServer (Live clock + Cinder): seven tabs at 51 px each (six since the About merge), Hydra opens the sketches, 👁 before
  joining -> Room, after joining it opens My animation, drums / bass taps open Batterie / Basse, 🙂 opens My avatar;
  no page errors. Tests 133/133. Not tried on a phone.

### Changed (2026-12-16, 6.12.16.1: riff, song, drums, xyFilter, nanopad shared with the WebApp)
The WebApp's 12-14 copies had drifted (song names' default language, the X-Y filter's drum test, comments). The WebApp is now the source: `scripts/sync-core.mjs` copies `riff.ts`, `song.ts`, `drumGrid.ts`, `xyFilter.ts` into `src/core` (`web/src/workshop/riff|song|drums|xyFilter.ts` are one-line re-exports) and `nanopad.ts` to `web/src/nanopad.ts` (`WEB_FILES`, also listed in `src/core/web-files.json`); `test/core.test.ts` checks both. Edit them in the WebApp, then `pnpm sync-core`. Behaviour: the riff patch header says "written as a riff" (was "in the Reymenta Workshop"); the rest as before (every call passes the language). tsc clean, tests 133/133.

### Changed (2026-12-16, 6.12.16.2: the Play listing after a metadata rejection)
Play refused the listing's full description ("agissez en temps réel sur la performance !", typed in the Console): it must
describe the app's functions. `store/google-play/listing.md` has new FR/EN texts (writing songs by instrument, setlists and
exports, practice tools, the concert room). `scripts/store-shots.mjs` rewritten for the shell: reuses running dev servers
(else starts them with `JAM_OPEN=1`), a fresh browser context per language, a demo song seeded in localStorage (fretted, no
open string but low E: the track screen marks the others orange), 6 shots per language and device (Song bass / drums /
synth, setlists, the saved track, the room's bass pads); `--out`, `--only`. The old join/play shots deleted.
Same day, the SWA deploy failed ("Platform 'java' version '' is unsupported": Oryx now detects Java in `android/`): the
workflow builds the page itself (pnpm 10, Node 22) and uploads `dist` with `skip_app_build: true`; the API (`api/`) is
still built by Oryx. Same fix in the WebApp.

### Changed (2026-12-16, 6.12.16.5: BL songs 0-139 out of the public library)
The user archived BL songs 0-139 (`repos/scripts/archive-tracks.mjs`: `assets/archives/glsl`, out of `bl.json`), so
the public library (built from setlist `bl`) went from 156 tracks to 19; rebuilt and published the same day
(assets.batchass.fr/library: 19 tracks, the old patches 404). Tests: `hardwarepatch.test.ts` now reads
`assets/glsl/benthicremorse/benthicremorse.hw.strudel.js` (the library only carries plain twins, and amenfurnace is
archived); `workshop.test.ts` finds hexbolt's tab in `assets/archives/glsl` or `assets/glsl`.

### Fixed (2026-12-17, 6.12.17.1: the room's Riff tab showed no notes)
The rehearsal on the A22: in Synth 1's Riff tab a tapped piano-roll note didn't light up. The riff grid's styles are all
under `.ws` (the Workshop's root) and the room's `RoomRiff` section wasn't inside one, so the notes were stored but not
drawn (the bass tab only showed its fret numbers); now `ws riff room-riff`, with `.room-riff.ws` in `jam.css` undoing
the Workshop page's layout. Debug APK installed on the A22. Note: a tap only writes the note; it sounds once the loop
is sent ("Loop it in the jam").

### Changed (2026-12-16, 6.12.16.6: stand-ins for the SH-4d drums)
The WebApp's hardware patches now call `await sh4dKit(...)` and `.sh4ddrums(...)` (drums on the SH-4d's rhythm part):
`web/src/workshop/strudelEngine.ts` has a do-nothing `sh4dKit` and `.sh4ddrums()` (the parts play on the phone's own
samples). `test/hardwarepatch.test.ts` evaluates every `*.hw.strudel.js` with an `sh4dKit(` call in `assets/glsl` and
`assets/archives/glsl` (`scale`/`voicing` stubbed: @strudel/tonal isn't a dependency), events within 64 cycles.

### Changed (2026-12-17, 6.12.17.2: the join carousel's app clips re-recorded)
`music` and `strudel` (web/public/showcase, from 2026-11-22) showed the old start screen and Workshop. `scripts/showcase-app-clips.mjs`
follows the shell now: Join (`button.big`) > "Tous les instruments" > Synthé 1, the pads centred first (the lowest row sat under
the bottom tabs, so taps opened Infos), a melody for the 15 Fa# hijaz pads; the Workshop = the Biblio tab > ambivalence > the
track's Code tab (role `keys` in localStorage), lpf(700) live-coded to 1400 as before. Recorded on the Acer against Start-Dev
(audience + reymenta); eyes, circles, phone, vj, ableton unchanged (no app UI in them).
- 2026-12-18 (6.12.18.1): no code change; version bumped for a new Play versionCode (6121801). Debug APK installed on the
  phones plugged in (`.\android.ps1 -Build`), release AAB built (`.\android.ps1 -Release -NoWeb`) for the user to upload.
  The jam's names (Tabla → Percussion, clips as in Live, Basse Filtre + Résonance) come from `assets/jam/jam.json`, sent
  by the server: no app change needed for them.
- 2026-12-24 (6.12.24.1): `join-qr.mjs` checks the pane's height too: a pane a row or two short cut the QR's bottom
  (unreadable). The address line is dropped first; if the code itself doesn't fit, it says "Pane too short for the QR".
  Start-Dev.ps1's bottom row is now 50% of the window's height (was 45%).
- 2026-12-27 (6.12.27.1): **Zelia169's 16 songs in the public library** (the user: so that Zelia's musicians can use the app, now
  on Google Play). `assets/public/tracks.json` has the setlist `zelia169` and `noShaders: ["ZE"]` (shaders by other authors, not
  used by the app: not published), `artists.json` a Zelia169 entry (name + Facebook link; no bio or logo yet). 12 songs have a tab
  and a patch (bass only); brucez, gotsoul, untitledtitled, clearer only a title until their tabs are made. The songs come from the
  online library, not from the APK: after a new tab, `node live/build-public-library.mjs` then `node live/sync-assets.mjs --only
  tracks --apply` is enough, no new Play release. `pnpm sync-core` (scales, tabFold), stand-ins for `.srvcc`, `dlProgram`,
  `swapSounds`. New tests: `zelia.test.ts`, and every public patch plays notes (`hardwarepatch.test.ts`); 136/136, 3 minutes (all
  the hardware patches really evaluate now). Seen in headless Chrome at phone size, not on a phone. Debug APK and signed AAB
  (versionCode 6122701) built. Library published the same day on the user's OK (public: they were told anyone can see it).
- 2026-12-29 (6.12.29.1, on the Dell): **Ableton Live's set from TSWebsocketServer** (its LiveOSCQuery client, 6.12.29.1:
  `{"event":"live","from":"liveoscquery",connected,tempo,playing,root,scale,scaleIntervals,tracks,scenes}`).
  `src/server/liveSet.ts`: `parseLiveSet` (validated), `modeForIntervals` (Live's scale steps -> a Jam mode, exact match),
  `jamScaleFromLive`. `main.ts` keeps the last one (`/status` `live`: tempo, scale, track/scene counts, `jamFollows`); with
  **`"liveScale": true` in jam.json** (off by default) the Jam follows Live's scale (`jam.setScale`, held notes end, the phones
  get the new pads); a Live scale with no Jam mode is logged once and the Jam keeps its own. Tests `test/liveset.test.ts` (3).
  Not tried with Live.
- 2026-12-29 (6.12.29.2, on the Dell): **events: a visuals-only night with a dark look** (Dark Paca, 9 January 2027: DJs play
  EBM / industrial / dark wave, the audience plays only the visuals; 22 January is music + visuals again). The app isn't
  changed per event: the audience server tells the phones.
  - `assets/events/<name>.json` (`darkpaca`: `mode` visuals, `theme` dark; `fraug`: full, default), `src/room/event.ts`.
    The audience server reads `EVENT` (env / .env; `Start-Show.ps1 -Audience -Event darkpaca` -> `Start-Dev.ps1 -Event`), sends
    `{t:"event",mode,theme,title}` with every welcome, `POST /admin/event/<name>|none` switches it live (localhost + X-Token),
    `/status` has `event`. Before joining, `/api/config` gives the same from `SHOW_MODE` / `SHOW_THEME` / `SHOW_TITLE`, only from
    12 h before `SHOW_OPEN_FROM` to `SHOW_OPEN_UNTIL` (or `SHOW_FORCE=open`): `live/Show-Access.ps1 plan ... -Event darkpaca`
    sets them, a plan without `-Event` removes them. The page never saves it (`web/src/event.ts`; the server's wins).
  - **visuals**: no instrument buttons, no Hydra, no ▶ / tempo in the top bar; bottom tabs Room / About / Data only; the room
    lists only My animation / My avatar (`App.tsx`); the bass sound settings hidden. Only the UI: the code is all there.
  - **dark**: names from machines ("Piston rouillé / Rusty piston", `names.ts` `nameFor(id, 'dark')`) and a narrow palette
    (`DARK_HUES`: a hue the phone asks for outside it is refused, `Room.theme`); `web/src/theme-dark.css` (black, blood red,
    condensed uppercase, square buttons, scanlines on the pad) on `<html data-theme="dark">`; the avatars through the SVG
    filter `#duotone-dark` (`web/index.html`: lightness -> black / blood red / bone). Projector: `tools/avatars-duotone.py`
    makes `assets/images/avatar-atlas-dark.png` with the same table; `assets/glsl/audiencetest/audience-dark.glsl` (each of
    the first 8 phones' mark where it points: reticle / pulsing block / gear for eye / dot / kaleidoscope, a cross with none;
    the avatars rising with a glitch; red scanlines with the taps, a sweep with the shakes; the kick pulses the marks) is
    `fbo8.json` of the ten dp folders (also written by `scripts/dark-paca.mjs`), `mix.json` iWeight8 = 1 (Cinder's mixette
    adds the layers, and this one is black when nobody plays).
  - `pnpm wifi-qr` (`scripts/wifi-qr.mjs`): a venue without Wi-Fi: the A22's hotspot QR (asks its password, or
    `WIFI_PASSWORD`) next to the page's, `assets/images/reymenta-qr-wifi.png` (git-ignored), shown by the dp setlist's first
    folder `dpqr`.
  - Tests `test/event.test.ts` (3); tsc, vite build; `audience-dark.glsl` compiles in WebGL2 (`pnpm glsl-check`). Not seen on a
    phone, in a browser or in Cinder. **The Android app needs a new build (Acer) to know `{t:"event"}`**; an older app ignores
    it and shows everything.
  - **8 own animations** (was 4; the user, keeping the blue dark hues): 4 wave, 5 burst, 6 spiral, 7 glitch. `ANIMS` = 8,
    so `lookValue` packs (anim + 0.001 + x * 0.998) / 8 and **every shader decoding it uses 8** (`audience-dark.glsl`,
    `audience-scenes.glsl`, `audience_eyes.glsl`; 4-decimal rounding still safe: room.test.ts checks every kind).
    Dark: sonar squares, shrapnel, an arm of dashes, torn bars; scene 8 "Chacun": rings, a spark burst, a palette spiral,
    RGB-split bars. Phone: `ANIM_NAMES`/`ANIM_PREVIEW` + SVG previews for spiral and glitch (wave and burst reuse the
    scene ones). Rendered in headless Chrome (WebGL2), not seen in Cinder; an older Android app offers only the first 4.
- 2026-12-31 (6.12.31.1, on the Dell): **`pnpm print-qr`** (`scripts/print-qr.mjs`): the join QR on paper, an A4 PDF in
  `../export/qr/<name>.pdf` (+ its .html) through headless Edge/Chrome, black on white: page 1 a poster (title, date, place,
  "Jouez les visuels / Play the visuals", the QR of https://live.brucelane.fr/, three steps FR/EN), page 2 eight cards to cut
  out. Defaults = Dark Paca (9 January 2027, `--mode visuals`); `--title --date --place --name --mode full --url` for another
  night. No code in the QR (SHOW_CODE=none), so the paper never goes stale. Made for Dark Paca the same day; `pnpm show-qr none`
  rewritten too. How many phones: the room takes 64 (`MAX_PLACES`), Web PubSub Free 20 connections in all (the audience
  server's included): the Standard resource (`../studies/reymenta-audience.md`, ~€1.5 a day) for more.
