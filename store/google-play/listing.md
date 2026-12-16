# Google Play listing (French default, English translation)

App name: **Reymenta**
Category: Music & Audio (or Entertainment). Contains ads: no. In-app purchases: no. Target audience: 13+.
Privacy policy: https://assets.batchass.fr/reymenta/privacy.html
Graphics: `icon-512.png`, `feature-graphic-1024x500.png`, `phone/*.png` (1080x1920), `tablet-7/*.png` and `tablet-10/*.png` (1200x1920) made by `scripts/make-icons.ps1`
and `scripts/store-shots.mjs`.

Texts rewritten on 2026-12-16 after Play's metadata rejection (the Console's full description, "agissez en temps réel
sur la performance !", didn't describe the app's functions). Paste these as they are.

## Français

**Description courte (80 caractères max)**
Écrivez basse, clavier et batterie, et jouez en direct aux concerts Reymenta.

**Description complète**
Reymenta est une appli musicale en deux parties : un atelier pour écrire vos morceaux (basse, clavier, batterie) et une salle pour jouer en direct pendant les concerts audiovisuels de Reymenta.

ÉCRIRE UN MORCEAU (onglet Morceau)
• Choisissez votre instrument en haut de l'écran : basse, batterie ou synthé.
• Basse : tablature 4 cordes, piano roll, manche et accordeur (par le micro du téléphone).
• Batterie : grille de 16 pas par mesure, 16 kits de boîtes à rythmes.
• Synthé : piano roll sur deux octaves, plusieurs sons.
• Un morceau = des sections (Intro, Couplet, Refrain…) de 1 à 4 mesures, répétées de 1 à 16 fois.
• Lecture / arrêt et tempo dans la barre du haut : tout ce que vous écrivez se joue sur le téléphone.

BIBLIOTHÈQUE ET EXPORTS
• Rangez vos morceaux dans vos propres setlists.
• Exportez un morceau en MIDI (.mid) ou en projet Ableton Live (.als) avec piste de clic, décompte et sections.
• Sauvegardez ou importez toute votre bibliothèque dans un fichier.

POUR TRAVAILLER
• Mode entraînement : jouez par-dessus le morceau, sans la basse, en boucle sur une section, au ralenti.
• Accordeur chromatique et manche de basse ou de guitare.
• Croquis visuels Hydra (code qui dessine en direct, au rythme de la musique).

PENDANT LE CONCERT (onglet Salle)
• Rejoignez la salle par le QR code du concert : vous recevez un nom et une couleur.
• Jouez une partie (pads, boucles) avec le reste du public, inclinez ou secouez le téléphone pour faire bouger les images projetées, envoyez votre avatar à l'écran.

Sans compte, sans publicité, sans achat. Vos morceaux restent sur votre téléphone. Pendant le concert, seuls des nombres (inclinaison, toucher, notes) partent vers la salle, et rien n'est gardé. L'atelier marche hors ligne ; la salle passe par le Wi-Fi du lieu ou la 4G. Français et anglais.

## English

**Short description (80 characters max)**
Write bass, keys and drum parts, and play live at Reymenta's concerts.

**Full description**
Reymenta is a music app in two parts: a workshop to write your own songs (bass, keys, drums) and a room to play live during Reymenta's audiovisual concerts.

WRITE A SONG (Song tab)
• Pick your instrument at the top of the screen: bass, drums or synth.
• Bass: 4-string tab, piano roll, fretboard and a tuner (through the phone's microphone).
• Drums: a 16-step grid per bar, 16 drum machine kits.
• Synth: a two-octave piano roll, several sounds.
• A song = sections (Intro, Verse, Chorus…) of 1 to 4 bars, each repeated 1 to 16 times.
• Play / stop and tempo in the top bar: everything you write plays on the phone.

LIBRARY AND EXPORTS
• Keep your songs in your own setlists.
• Export a song as MIDI (.mid) or as an Ableton Live set (.als) with a click track, a count-in and the sections.
• Back up or import your whole library as one file.

PRACTICE
• Practice mode: play over the song, without the bass, looping a section, slowed down.
• Chromatic tuner, bass or guitar fretboard.
• Hydra visual sketches (code that draws live, in time with the music).

DURING THE CONCERT (Room tab)
• Join the room with the concert's QR code: you get a name and a colour.
• Play a part (pads, loops) with the rest of the audience, tilt or shake the phone to move the projected visuals, send your avatar to the screen.

No account, no ads, no purchases. Your songs stay on your phone. During the concert only numbers (tilt, touch, notes) go to the room, and nothing is kept. The workshop works offline; the room uses the venue's Wi-Fi or 4G. French and English.

## Screenshots

`node scripts/store-shots.mjs` (2026-12-16, after the rejection; the old ones showed only join/play): per folder
(`phone/` 1080x1920, `tablet-7/`, `tablet-10/` 1200x1920), 6 per language with a demo song "Nuit bleue" / "Blue night":
1 Song tab bass tab, 2 drum grid, 3 synth piano roll, 4 setlists, 5 the saved song seen by the bass player, 6 the room's
bass pads. Upload the `-fr` files to the French listing and the `-en` files to the English translation.

## Data safety form (answers)

- Data collected: **none** stored. Data shared: **none**.
- Sent while playing, not stored: device motion values and touch position (app functionality), a random app-generated ID.
  In Play's form this is "processed ephemerally" (not collected): no personal data, no location, no identifiers tied to the
  person or device.
- Encrypted in transit: yes over the internet (wss); on a venue's local network the link to the show PC is plain ws.
- Users can request deletion: nothing is kept.

## Release steps

1. `pnpm bump` (new version), `pnpm androidrelease` -> `android/app/build/outputs/bundle/release/app-release.aab`
   (signed with the upload key `%USERPROFILE%\.android-keys\reymenta-upload.jks`, Play App Signing).
2. Play Console: create the app (Reymenta, default language French), App content (privacy policy, ads: no, data safety
   as above, target audience, content rating questionnaire), store listing (texts and graphics above).
3. **Closed testing first** (new personal developer accounts): a closed test track with **at least 12 testers opted
   in for 14 days in a row** before production can be requested. Upload the AAB there, add the testers' Google
   accounts (a Google Group is easiest), share the opt-in link.
4. After the 14 days: apply for production access, then promote the release.
