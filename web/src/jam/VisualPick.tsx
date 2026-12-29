// The Jam's visuals on the phone (2026-11-28): the projector scenes to vote for (jam.json "visuals", the room's most
// chosen one is shown, src/jam/visualVote.ts) and a light 2D preview of the chosen scene drawn here (not Cinder's
// shader: phones are too slow for those), following this phone's finger or tilt.
import type { JamVisualsMsg } from '../../../src/room/protocol';
import type { Lang } from '../i18n';

const TEXTS = {
  fr: { vote: 'Votez pour la scène projetée', onScreen: "à l'écran", votes: (n: number) => `${n} vote${n > 1 ? 's' : ''}` },
  en: { vote: 'Vote for the projected scene', onScreen: 'on screen', votes: (n: number) => `${n} vote${n > 1 ? 's' : ''}` },
};

/** The own animations (protocol ANIMS, 2026-12-13): each person picks theirs, drawn at their point on the projector
 *  (audience-scenes.glsl scene 8 "Chacun", audience-dark.glsl). 0 = none. 4..7 since 2026-12-29. */
export const ANIM_NAMES = {
  fr: ['Aucune', '👁 Œil', '⚪ Point', '✳ Kaléido', '◎ Vague', '✸ Éclat', '🌀 Spirale', '▦ Glitch'],
  en: ['None', '👁 Eye', '⚪ Dot', '✳ Kaleido', '◎ Wave', '✸ Burst', '🌀 Spiral', '▦ Glitch'],
};
/** the preview drawn on the phone for an own animation (ScenePreview's names) */
export const ANIM_PREVIEW = ['', 'Yeux', 'Point', 'Kaleidoscope', 'Vague', 'Artifice', 'Spirale', 'Glitch'];

export function AnimPick({ lang, mine, onPick }: { lang: Lang; mine: number; onPick: (k: number) => void }) {
  const names = ANIM_NAMES[lang];
  return (
    <div className="vis-pick">
      <span className="jam-dim">{lang === 'fr' ? 'Votre animation sur l’écran (chacun la sienne)' : 'Your animation on the screen (each their own)'}</span>
      <div className="vis-scenes">
        {names.map((name, k) => (
          <button key={k} className={k === mine ? 'vis-mine' : ''} onClick={() => onPick(k)}><b>{name}</b></button>
        ))}
      </div>
    </div>
  );
}

export function VisualPick({ lang, vis, mine, onPick }: { lang: Lang; vis?: JamVisualsMsg; mine: number; onPick: (s: number) => void }) {
  if (!vis || !vis.scenes.length) return null;
  const t = TEXTS[lang];
  return (
    <div className="vis-pick">
      <span className="jam-dim">{t.vote}</span>
      <div className="vis-scenes">
        {vis.scenes.map((name, i) => (
          <button key={i} className={`${i === mine ? 'vis-mine' : ''}${i === vis.cur ? ' vis-cur' : ''}`} onClick={() => onPick(i === mine ? -1 : i)}>
            <b>{name}</b>
            <span className="jam-dim">{i === vis.cur ? t.onScreen : t.votes(vis.votes[i] ?? 0)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The chosen scene, drawn small over the touch pad; x, y in 0..1 (the phone's look: finger, else tilt). */
export function ScenePreview({ name, x, y, hue }: { name: string; x: number; y: number; hue: number }) {
  const n = name.toLowerCase();
  const color = `hsl(${hue} 80% 60%)`;
  if (/yeux|eye/.test(n)) {
    // one eye, its pupil looking toward the finger
    const px = 50 + (x - 0.5) * 22, py = 50 + (y - 0.5) * 22;
    return (
      <svg className="scene-preview" viewBox="0 0 100 100" aria-hidden="true">
        <ellipse cx="50" cy="50" rx="34" ry="24" fill="#f4f1ea" />
        <circle cx={px} cy={py} r="13" fill={color} />
        <circle cx={px} cy={py} r="6" fill="#050505" />
        <circle cx={px - 3} cy={py - 3} r="2" fill="#fff" />
      </svg>
    );
  }
  if (/constell/.test(n)) {
    // this phone's star, linked to a few fixed ones like the room on the projector
    const stars = [[18, 22], [80, 18], [86, 70], [24, 82], [55, 52]];
    const sx = 10 + x * 80, sy = 10 + y * 80;
    return (
      <svg className="scene-preview" viewBox="0 0 100 100" aria-hidden="true">
        {stars.map(([a, b], i) => <line key={i} x1={sx} y1={sy} x2={a} y2={b} stroke={color} strokeOpacity="0.45" strokeWidth="0.8" />)}
        {stars.map(([a, b], i) => <circle key={`s${i}`} cx={a} cy={b} r="1.8" fill="#cfd8ff" />)}
        <circle cx={sx} cy={sy} r="4" fill={color} />
      </svg>
    );
  }
  const sx = 10 + x * 80, sy = 10 + y * 80;
  if (/vague|wave/.test(n)) {
    // rings spreading from the finger
    return (
      <svg className="scene-preview" viewBox="0 0 100 100" aria-hidden="true">
        {[8, 18, 28, 38].map((r, i) => <circle key={i} cx={sx} cy={sy} r={r} fill="none" stroke={color} strokeOpacity={0.8 - i * 0.18} strokeWidth="1.5" />)}
      </svg>
    );
  }
  if (/auror/.test(n)) {
    // curtains bent by the tilt
    const bend = (x - 0.5) * 30;
    return (
      <svg className="scene-preview" viewBox="0 0 100 100" aria-hidden="true">
        {[0, 1, 2].map((k) => (
          <path key={k} d={`M0 ${40 + k * 8} C 30 ${25 + k * 8 + bend} 70 ${55 + k * 8 - bend} 100 ${38 + k * 8}`} fill="none"
            stroke={k === 1 ? '#a35cff' : '#3dffa0'} strokeOpacity="0.8" strokeWidth="4" strokeLinecap="round" />
        ))}
      </svg>
    );
  }
  if (/artifice|firework/.test(n)) {
    // a burst over the finger
    return (
      <svg className="scene-preview" viewBox="0 0 100 100" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return <line key={i} x1={sx + Math.cos(a) * 6} y1={sy + Math.sin(a) * 6} x2={sx + Math.cos(a) * 18} y2={sy + Math.sin(a) * 18} stroke={color} strokeWidth="1.6" strokeLinecap="round" />;
        })}
        <circle cx={sx} cy={sy} r="3" fill="#fff" />
      </svg>
    );
  }
  if (/kal[eé]ido/.test(n)) {
    // a mirrored star turned by the finger
    const turn = (x - 0.5) * 120;
    return (
      <svg className="scene-preview" viewBox="0 0 100 100" aria-hidden="true">
        <g transform={`rotate(${turn} 50 50)`}>
          {Array.from({ length: 6 }, (_, i) => (
            <path key={i} d="M50 50 L58 22 L50 12 L42 22 Z" fill={color} fillOpacity={i % 2 ? 0.45 : 0.85} transform={`rotate(${i * 60} 50 50)`} />
          ))}
        </g>
      </svg>
    );
  }
  if (/spiral/.test(n)) {
    // an arm of dashes turning, wound tighter by the finger's x
    const turns = 2 + x * 1.5, pts = Array.from({ length: 72 }, (_, i) => {
      const f = i / 71, a = f * turns * Math.PI * 2, r = 3 + f * 37;
      return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r];
    });
    return (
      <svg className="scene-preview" viewBox="0 0 100 100" aria-hidden="true">
        {pts.slice(1).map(([a, b], i) => i % 2 ? null :
          <line key={i} x1={pts[i][0]} y1={pts[i][1]} x2={a} y2={b} stroke={color} strokeWidth="2.2" strokeLinecap="round" />)}
      </svg>
    );
  }
  if (/glitch/.test(n)) {
    // a block of bars shifted sideways, around the finger
    const bars = [-12, 9, -4, 14, -9, 5, -15, 2];
    return (
      <svg className="scene-preview" viewBox="0 0 100 100" aria-hidden="true">
        {bars.map((dx, i) => <rect key={i} x={sx - 14 + dx * (0.4 + y)} y={sy - 16 + i * 4} width={18 + (i * 7) % 11} height="3"
          fill={i % 3 ? color : '#f4f1ea'} fillOpacity={i % 3 ? 0.85 : 0.6} />)}
      </svg>
    );
  }
  if (/fil|string/.test(n)) {
    // a string from the finger to the centre
    const mx = (sx + 50) / 2 + (sy - 50) * 0.15, my = (sy + 50) / 2 - (sx - 50) * 0.15;
    return (
      <svg className="scene-preview" viewBox="0 0 100 100" aria-hidden="true">
        <path d={`M${sx} ${sy} Q ${mx} ${my} 50 50`} fill="none" stroke={color} strokeWidth="1.6" />
        <circle cx="50" cy="50" r="3" fill="#fff4d6" />
        <circle cx={sx} cy={sy} r="3.5" fill={color} />
      </svg>
    );
  }
  return null; // circles: the pad's own dot already is the preview
}

/** True when the scene draws its own preview (the pad's dot is then hidden). */
export const hasScenePreview = (name: string) => /yeux|eye|constell|vague|wave|auror|artifice|firework|kal[eé]ido|spiral|glitch|fil|string/i.test(name);
