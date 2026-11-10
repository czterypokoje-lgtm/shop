import type { CSSProperties } from 'react';
import { withBase } from '@/lib/base';
import { SITE_CONFIG } from '@/config/site.config';
import VideoPicker, { type PickerItem } from './VideoPicker';

/*
 * The explainer videos (built in docs/videos, web copies in public/videos).
 * Each answers one question that stops an order. They are shown as a shelf:
 * one compact player and thumbnails to choose from, with the video that fits
 * the page in front. Nothing loads until the visitor presses play.
 *
 * The files are <id>.mp4, <id>.jpg (poster) and <id>.vtt (Dutch captions).
 */
export type VideoId = 'reparatie' | 'sleutelcode' | 'welke-sleutel' | 'inleren' | 'behuizing' | 'levertijd';

type Video = { title: string; description: string; seconds: number };

export const VIDEOS: Record<VideoId, Video> = {
  reparatie: { title: 'Autosleutel kapot? Wij repareren hem', description: 'Een knop die niet reageert of een gebroken behuizing: wat wij repareren, hoe het opsturen werkt en wat het kost.', seconds: 71 },
  sleutelcode: { title: 'Wat is een sleutelcode en waar vindt u die?', description: 'Waarom een foto of alleen een kenteken niet genoeg is, en de drie manieren om toch aan een passende sleutel te komen.', seconds: 118 },
  'welke-sleutel': { title: 'Welke autosleutel heb ik?', description: 'Knoppen tellen, bladtype, chip en frequentie: zo weet u welke sleutel u heeft.', seconds: 100 },
  inleren: { title: 'Wat is inleren, en wanneer is het nodig?', description: 'Waarom een nieuwe sleutel niets doet, wanneer inleren niet nodig is en hoe het gebeurt.', seconds: 90 },
  behuizing: { title: 'Sleutelbehuizing vervangen: kan ik dat zelf?', description: 'Printplaat en chip overzetten in een nieuwe behuizing, en de twee dingen waar het misgaat.', seconds: 99 },
  levertijd: { title: 'Levertijd en verzendkosten', description: 'Wanneer u uw sleutel in huis heeft, wat verzending kost en wat maatwerk betekent voor retour.', seconds: 78 },
};

/* The order on the shelf when no video is put in front. */
const ORDER: VideoId[] = ['reparatie', 'sleutelcode', 'welke-sleutel', 'inleren', 'behuizing', 'levertijd'];

/* Which video belongs in front on which advice article. */
const BY_ADVICE: Record<string, VideoId> = {
  'welke-autosleutel-heb-ik': 'welke-sleutel',
  'autosleutel-inleren-programmeren': 'inleren',
  'transponder-uitgelegd': 'inleren',
  'sleutelbehuizing-vervangen': 'behuizing',
  'autosleutel-kwijt-wat-nu': 'sleutelcode',
  'reservesleutel-laten-maken': 'sleutelcode',
  'klapsleutel-kapot-repareren': 'reparatie',
  'afstandsbediening-auto-werkt-niet': 'reparatie',
};
export const videoForAdvice = (slug: string): VideoId | undefined => BY_ADVICE[slug];

/*
 * Which question a buyer of this kind of article most often has. Categories not
 * listed (house keys, tools, machines) get no videos: these are about car keys.
 */
const BY_CATEGORY: Record<string, VideoId> = {
  behuizingen: 'behuizing',
  afstandsbedieningen: 'inleren',
  'universal-remotes': 'inleren',
  'smart-keys': 'inleren',
  transpondersleutels: 'inleren',
  transponders: 'inleren',
  printplaten: 'inleren',
  sleutelbaarden: 'sleutelcode',
  noodsleutels: 'sleutelcode',
  'sleutels-zonder-chip': 'sleutelcode',
};
export const videoForCategory = (category?: string | null): VideoId | undefined => (category ? BY_CATEGORY[category] : undefined);

const iso = (s: number) => `PT${Math.floor(s / 60)}M${s % 60}S`;

/* The shelf: every video, with `first` in front and already selected. */
export default function VideoShelf({ first, style }: { first?: VideoId; style?: CSSProperties }) {
  const ids = first ? [first, ...ORDER.filter((id) => id !== first)] : ORDER;
  const file = (id: VideoId, ext: string) => withBase(`/videos/${id}.${ext}`);
  const items: PickerItem[] = ids.map((id) => ({ id, title: VIDEOS[id].title, seconds: VIDEOS[id].seconds, src: file(id, 'mp4'), poster: file(id, 'jpg'), vtt: file(id, 'vtt') }));
  // Structured data for the video in front: that is the one this page is about.
  const lead = ids[0];
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: VIDEOS[lead].title,
    description: VIDEOS[lead].description,
    thumbnailUrl: `${SITE_CONFIG.origin}${file(lead, 'jpg')}`,
    contentUrl: `${SITE_CONFIG.origin}${file(lead, 'mp4')}`,
    uploadDate: '2026-11-10',
    duration: iso(VIDEOS[lead].seconds),
    inLanguage: 'nl',
  };
  return (
    <div style={style}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <VideoPicker items={items} />
    </div>
  );
}

/* A titled block for pages that need a heading above the shelf. */
export function VideoSection({ first, background = '#fff' }: { first?: VideoId; background?: string }) {
  return (
    <section className="section" style={{ background, paddingTop: 'clamp(1.5rem, 4vw, 2.5rem)', paddingBottom: 'clamp(1.5rem, 4vw, 2.5rem)' }}>
      <div className="container">
        <h2 className="section-title">Uitleg in <span>beeld</span></h2>
        <p style={{ margin: '0 0 1.25rem', color: '#475569', maxWidth: 640 }}>
          Kies uw vraag. Korte video&apos;s, met ondertiteling.
        </p>
        <VideoShelf first={first} />
      </div>
    </section>
  );
}
