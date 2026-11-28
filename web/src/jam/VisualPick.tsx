// The Jam's visuals on the phone (2026-11-28): the projector scenes to vote for (jam.json "visuals", the room's most
// chosen one is shown, src/jam/visualVote.ts) and a light 2D preview of the chosen scene drawn here (not Cinder's
// shader: phones are too slow for those), following this phone's finger or tilt.
import type { JamVisualsMsg } from '../../../src/room/protocol';
import type { Lang } from '../i18n';

const TEXTS = {
  fr: { vote: 'Votez pour la scène projetée', onScreen: "à l'écran", votes: (n: number) => `${n} vote${n > 1 ? 's' : ''}` },
  en: { vote: 'Vote for the projected scene', onScreen: 'on screen', votes: (n: number) => `${n} vote${n > 1 ? 's' : ''}` },
};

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
  return null; // circles: the pad's own dot already is the preview
}
