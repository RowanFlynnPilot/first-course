// The chef. Rank decides the costume; the cook's look and the extras they wear
// are drawn over it. `idle` gives the two-frame bob, for the places the chef is
// standing around (the menu, the chef sheet, a promotion). The ladder and the
// editor stay still. On the ladder, a rank not reached yet is a silhouette.

import type { ExtraId } from '../lib/extras'
import { RANKS, type RankIndex } from '../lib/leveling'
import { SILHOUETTE_PALETTE, spriteFrames, spritePalette, type Look } from './chefSprites'
import { PixelArt } from './PixelArt'

export function ChefSprite({
  rank,
  look,
  extras,
  scale,
  idle = false,
  decorative = false,
  silhouette = false,
}: {
  rank: RankIndex
  look: Look
  /** Only extras the cook has earned: see wornExtras in lib/extras.ts. */
  extras: readonly ExtraId[]
  scale: number
  idle?: boolean
  /** The text beside it names the chef or the rank (the menu's chef card, the ladder). */
  decorative?: boolean
  /** A rank ahead: the shape only, in greys. */
  silhouette?: boolean
}) {
  const frames = spriteFrames(rank, look, extras)
  return (
    <PixelArt
      frames={idle ? frames : frames.slice(0, 1)}
      palette={silhouette ? SILHOUETTE_PALETTE : spritePalette(look)}
      scale={scale}
      label={`Your chef: ${RANKS[rank].name.toLowerCase()}`}
      className={silhouette ? 'sprite sprite-silhouette' : 'sprite'}
      idle={idle}
      decorative={decorative}
    />
  )
}
