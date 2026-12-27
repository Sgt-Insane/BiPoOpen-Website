import { FORMATIONS, getBadgeDefinition, getRecordDefinition, type PlayerAchievements } from '@bipo/shared';
import { formatSeason } from './league';

export type AchievementTab = 'records' | 'badges' | 'formations';
export type RecordStanding = PlayerAchievements['records'][number];
export type TitleType = PlayerAchievements['titles'][number]['type'];

// ─── Rekorde ───

// "62 %", "4:53 min" und bei Orten "5/17"
export const formatRecordValue = ({ key, total }: Pick<RecordStanding, 'key' | 'total'>, value: number) => {
    const { unit } = getRecordDefinition(key);
    if (unit === 'min') return value > 0 ? `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')} min` : '–';
    return `${value.toLocaleString('de-DE', { maximumFractionDigits: 1 })}${total ? `/${total}` : ''}${unit ? ` ${unit}` : ''}`;
};

// Gehaltene Rekorde zuerst
export const getRecordList = ({ records }: PlayerAchievements, isNegative: boolean) => records
    .filter(({ key }) => !!getRecordDefinition(key).isNegative === isNegative).sort((a, b) => Number(b.isHolder) - Number(a.isHolder));

// Eigener Wert unter dem Rekord eines anderen
export const getOwnRecordLine = (record: RecordStanding) => {
    const { own, count, best, rank, key } = record;
    const { minimum } = getRecordDefinition(key);
    if (minimum && !count) return 'du: –';
    const value = `du: ${formatRecordValue(record, own)}`;
    if (minimum && count < minimum.count) return `${value} · ${count}/${minimum.count} ${minimum.unit}`;
    // Der Rekord gehoert dem, der den Wert zuerst erreicht hat
    if (own === best) return `${value} · gleichauf`;
    return rank ? `${value} · Platz ${rank}` : value;
};

// ─── Titel ───

const TITLES: Record<TitleType, { label: string; name: string; description: string }> = {
    open: { label: 'BiPo Open', name: 'des BiPo Open', description: 'Ein BiPo Open gewinnen' },
    league: { label: 'BiPo League', name: 'der BiPo League Saison', description: 'Eine Saison der BiPo League gewinnen' },
    allstar: { label: 'All-Star Turnier', name: 'des All-Star Turniers', description: 'Ein All-Star Turnier gewinnen' },
};

// Eine Zeile oder Karte mit allem, was das Fenster dazu zeigt
export type AchievementEntry = {
    id: string; isUnlocked: boolean; emoji: string; label: string; caption: string; description: string;
    reachedAt: number | null; otherCount: number | null; otherNames: string[]; percent: number | null;
};

const dateFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'Europe/Berlin' });

// Gewonnene Titel, danach die Turniere, die noch fehlen
export const getTitleEntries = ({ titles }: PlayerAchievements): AchievementEntry[] => {
    const base = { emoji: '🏆', percent: null };
    const won = titles.map(({ type, season, division, wonAt, ...others }): AchievementEntry => {
        const suffix = division ? ` · ${division}. Liga` : '';
        // "2025-26" -> "25/26"
        const caption = type === 'league' ? `Meister ${formatSeason(season).slice(2)}${suffix}` : `Sieger ${season}`;
        return {
            ...base, ...others, id: `${type}-${season}-${division}`, isUnlocked: true, label: TITLES[type].label, caption, reachedAt: wonAt,
            description: `Gewinner ${TITLES[type].name} ${formatSeason(season)}${suffix}`,
        };
    });
    const open = (Object.keys(TITLES) as TitleType[]).filter(type => !titles.some(title => title.type === type)).map((type): AchievementEntry => ({
        ...base, id: type, isUnlocked: false, label: TITLES[type].label, caption: 'Noch kein Titel', description: TITLES[type].description, reachedAt: null, otherCount: null, otherNames: [],
    }));
    return [...won, ...open];
};

// ─── Abzeichen ───

// Erreichte zuerst. Erreichte Stufen heissen beim Namen ("Legende", "300 Spiele · 26.09.26"), offene nach dem Ziel ("500 Spiele", "372 / 500")
export const getBadgeEntries = ({ badges }: PlayerAchievements, group: 'milestone' | 'performance'): AchievementEntry[] => badges
    .filter(({ id }) => getBadgeDefinition(id).group === group)
    .sort((a, b) => Number(b.isUnlocked) - Number(a.isUnlocked))
    .map(({ value, ...badge }) => {
        const { series, target, unit = '', emoji, name, goal, description } = getBadgeDefinition(badge.id);
        const progress = series && value !== null ? `${Math.floor(value).toLocaleString('de-DE')} / ${target!.toLocaleString('de-DE')}${unit}` : goal;
        return {
            ...badge, emoji, description,
            label: badge.isUnlocked || !series || series === 'winrate' ? name : goal,
            caption: badge.isUnlocked ? [goal, badge.reachedAt && dateFormat.format(badge.reachedAt)].filter(Boolean).join(' · ') : progress,
            percent: badge.isUnlocked || value === null ? null : Math.min(100, value / target! * 100),
        };
    });

// ─── Zusammenfassung ───

export const getAchievementCounts = (achievements: PlayerAchievements): Record<AchievementTab, { unlocked: number; total: number }> => {
    const count = (list: { isUnlocked: boolean }[]) => ({ unlocked: list.filter(({ isUnlocked }) => isUnlocked).length, total: list.length });
    const records = getRecordList(achievements, false);
    return {
        records: { unlocked: records.filter(({ isHolder }) => isHolder).length, total: records.length },
        badges: count([...getTitleEntries(achievements), ...achievements.badges]),
        formations: { unlocked: achievements.formations.length, total: FORMATIONS.length },
    };
};
