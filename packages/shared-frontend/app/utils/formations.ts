import type { Formation, FormationEffect } from '@bipo/shared';

// [Farbe, dunkler Ton] der Animation und des Bilds
export const FORMATION_COLORS: Record<FormationEffect, [string, string]> = {
    wall: ['#8B5E3C', '#3B2414'],
    donut: ['#F27BAA', '#7A2848'],
    hole: ['#8E4EC6', '#3A1260'],
    towers: ['#5DB2E6', '#2B6C9C'],
    stripe: ['#1F8A70', '#26302D'],
    hair: ['#5B7391', '#141B28'],
    eye: ['#C1121F', '#1A0004'],
    spin: ['#5B6B7A', '#1F262E'],
    diamond: ['#C2151C', '#5E070C'],
    mankini: ['#3FA9D6', '#175F85'],
    letter: ['#E2001A', '#5E000B'],
    van: ['#C1121F', '#16181B'],
    pyramid: ['#2F9E6E', '#0B3325'],
    plug: ['#D6409F', '#5B1140'],
    triangle: ['#1479B8', '#062B45'],
    pipeline: ['#2C7DA0', '#012A4A'],
    checkpoint: ['#5F7486', '#1B242C'],
    bra: ['#D6336C', '#5E1130'],
};

// Hintergrund hinter dem Bild einer Formation (die Becher haben weisse Raender)
export const getFormationTileStyle = ({ effect }: Formation) => {
    const [color, dark] = FORMATION_COLORS[effect];
    return { background: `radial-gradient(circle at 50% 45%, color-mix(in srgb, ${color} 60%, ${dark}) 0%, ${dark} 100%)` };
};
