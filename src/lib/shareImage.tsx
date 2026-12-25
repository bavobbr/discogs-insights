import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import type { PersonaData } from './personaStorage';

/**
 * The images people see when a page or persona is shared. They carry our name, so what is on them
 * comes from here or from storage, never from the address: anyone can write that.
 */

// Colours
const SURFACE  = '#131313';
const PRIMARY  = '#FF4F00';
const WHITE    = '#E5E2E1';
const MUTED    = 'rgba(229,226,225,0.45)';
const CARD_BG  = '#1E1E1E';

// Read from disk once per server instance. These must be TTF: ImageResponse cannot read WOFF2.
const loadFont = (weight: 700 | 900) =>
  readFile(join(process.cwd(), `src/assets/fonts/inter-${weight}.ttf`));
const fontFiles = Promise.all([loadFont(700), loadFont(900)]);

const getFonts = async () => {
  const [boldFont, blackFont] = await fontFiles;
  return [
    { name: 'Inter', data: boldFont,  weight: 700 as const, style: 'normal' as const },
    { name: 'Inter', data: blackFont, weight: 900 as const, style: 'normal' as const },
  ];
};

interface PageCard {
  title: string;
  description: string;
  label?: string;
}

const SITE: PageCard = { title: 'Vinyl Pulse', description: 'A deep groove crate digger dashboard.' };

const PAGES = new Map<string | null, PageCard>([
  ['collection',   { ...SITE, label: 'COLLECTION' }],
  ['genre',        { title: 'Genre Matrix', label: 'GENRE MATRIX', description: 'A deep dive into the specific vibrations and styles that define your rotation.' }],
  ['artists',      { title: 'Top Artists', label: 'TOP ARTISTS', description: 'Deep insights into your most collected artists.' }],
  ['decades',      { title: 'Decade Heatmap', label: 'DECADE HEATMAP', description: 'A visual archeology of sound across your collection.' }],
  ['then-and-now', { title: 'Then & Now', label: 'THEN & NOW', description: 'How your collection moves through time.' }],
  ['vault',        { title: 'The Vault', label: 'THE VAULT', description: 'Your most coveted, rare, and personal masterpieces.' }],
]);

export async function renderPersonaCard(persona: PersonaData | null, headers?: Record<string, string>): Promise<ImageResponse> {
  const title = persona?.title || 'Sonic Persona';
  const description = persona?.description || 'AI-driven musical identity analysis based on your Discogs collection.';
  // In local development the portraits are files of the site itself, which ImageResponse cannot fetch
  const portrait = [persona?.images.male, persona?.images.female].find(url => url?.startsWith('https://'));

  return new ImageResponse(
    <div
      style={{
        display: 'flex', width: '100%', height: '100%',
        background: SURFACE, fontFamily: 'Inter',
      }}
    >
      {/* Portrait — right half */}
      {portrait && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={portrait}
          alt=""
          style={{
            position: 'absolute', right: 0, top: 0,
            width: '50%', height: '100%', objectFit: 'cover',
          }}
        />
      )}
      {/* Gradient fade over portrait */}
      <div style={{
        position: 'absolute', inset: 0,
        background: portrait
          ? 'linear-gradient(90deg, #131313 45%, rgba(19,19,19,0.6) 70%, rgba(19,19,19,0.1) 100%)'
          : 'transparent',
        display: 'flex',
      }} />

      {/* Left content */}
      <div style={{
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        padding: '56px 64px', width: portrait ? '60%' : '100%', position: 'relative',
      }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 32, height: 32, background: PRIMARY,
            transform: 'rotate(45deg)', flexShrink: 0,
          }} />
          <span style={{
            fontSize: 14, fontWeight: 900, color: WHITE,
            letterSpacing: '0.2em', textTransform: 'uppercase', marginLeft: 8,
          }}>
            VINYL PULSE
          </span>
        </div>

        {/* Persona content */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <span style={{
            fontSize: 11, fontWeight: 700, color: PRIMARY,
            letterSpacing: '0.35em', textTransform: 'uppercase',
          }}>
            SONIC PERSONA
          </span>
          <span style={{
            fontSize: title.length > 30 ? 44 : 56,
            fontWeight: 900, color: WHITE,
            letterSpacing: '-0.03em', lineHeight: 1.0,
            textTransform: 'uppercase',
          }}>
            {title}
          </span>
          <span style={{
            fontSize: 18, fontWeight: 400, color: MUTED,
            lineHeight: 1.5, maxWidth: 500,
            display: 'block',
            lineClamp: 3,
          }}>
            {description}
          </span>
        </div>

        {/* Footer */}
        <span style={{
          fontSize: 12, fontWeight: 700, color: MUTED,
          letterSpacing: '0.2em', textTransform: 'uppercase',
        }}>
          vinyl-pulse.app
        </span>
      </div>
    </div>,
    { width: 1200, height: 630, fonts: await getFonts(), headers }
  );
}

/** The card of a page, or of the site when there is no such page. */
export async function renderPageCard(page: string | null): Promise<ImageResponse> {
  const { title, description, label } = PAGES.get(page) ?? SITE;

  return new ImageResponse(
    <div
      style={{
        display: 'flex', width: '100%', height: '100%',
        background: SURFACE, fontFamily: 'Inter',
        padding: '56px 72px',
      }}
    >
      {/* Decorative vinyl rings — top right */}
      <div style={{
        position: 'absolute', top: -80, right: -80,
        width: 400, height: 400, borderRadius: '50%',
        border: '1px solid rgba(255,79,0,0.12)', display: 'flex',
      }} />
      <div style={{
        position: 'absolute', top: -20, right: -20,
        width: 280, height: 280, borderRadius: '50%',
        border: '1px solid rgba(255,79,0,0.08)', display: 'flex',
      }} />
      <div style={{
        position: 'absolute', top: 80, right: 80,
        width: 120, height: 120, borderRadius: '50%',
        background: CARD_BG, display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <div style={{
          width: 20, height: 20, borderRadius: '50%',
          background: '#0E0E0E', border: '4px solid #2A2A2A', display: 'flex',
        }} />
      </div>

      {/* Left: content */}
      <div style={{
        display: 'flex', flexDirection: 'column',
        justifyContent: 'space-between', flex: 1,
      }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 36, height: 36, background: PRIMARY,
            transform: 'rotate(45deg)', flexShrink: 0,
          }} />
          <span style={{
            fontSize: 16, fontWeight: 900, color: WHITE,
            letterSpacing: '0.2em', textTransform: 'uppercase', marginLeft: 10,
          }}>
            VINYL PULSE
          </span>
        </div>

        {/* Main text */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {label && (
            <span style={{
              fontSize: 12, fontWeight: 700, color: PRIMARY,
              letterSpacing: '0.4em', textTransform: 'uppercase',
            }}>
              {label}
            </span>
          )}
          <span style={{
            fontSize: title === 'Vinyl Pulse' ? 80 : 60,
            fontWeight: 900, color: WHITE,
            letterSpacing: '-0.03em', lineHeight: 1.0,
            textTransform: 'uppercase',
          }}>
            {title}
          </span>
          <span style={{
            fontSize: 22, fontWeight: 400, color: MUTED,
            lineHeight: 1.5, maxWidth: 620,
          }}>
            {description}
          </span>
        </div>

        {/* Footer */}
        <span style={{
          fontSize: 13, fontWeight: 700, color: MUTED,
          letterSpacing: '0.2em', textTransform: 'uppercase',
        }}>
          vinyl-pulse.app
        </span>
      </div>
    </div>,
    { width: 1200, height: 630, fonts: await getFonts() }
  );
}
