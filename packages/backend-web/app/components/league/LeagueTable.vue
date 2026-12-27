<script setup lang="ts">
import type { Game } from '@bipo/shared';

// games: Spiele, die in dieser Tabelle zaehlen, aelteste zuerst. Ohne slots gibt es keine Zonen
const props = defineProps<{ teams: Team[]; games: Game[]; slots?: LeagueSlots }>();
const emit = defineEmits<{ select: [teamId: string] }>();
const { toggle } = useInfoBubble();

const rows = computed(() => {
    const table = getLeagueTable(props, props.games);
    const zones = table.map((_, index) => (props.slots ? getZone(index, table.length, props.slots) : null));
    return table.map((row, index) => ({
        ...row,
        team: props.teams.find(({ id }) => id === row.teamId)!,
        difference: row.hits - row.hitsAgainst,
        form: getRecentForm(props.games, row.teamId),
        zone: zones[index],
        isZoneEnd: index < table.length - 1 && zones[index] !== zones[index + 1],
    }));
});
const COLUMNS = [{ long: 'Spiele', short: 'SP' }, { long: 'Siege', short: 'S', isStrong: true }, { long: 'Niederlagen', short: 'N' }, { long: 'Differenz', short: 'Diff' }];
</script>

<template>
    <div class="LeagueTable">
        <table>
            <thead>
                <tr>
                    <th scope="col">#</th>
                    <th scope="col" class="team">Team</th>
                    <th v-for="{ long, short, isStrong } in COLUMNS" :key="short" scope="col" :class="{ strong: isStrong }">
                        <InfoWord term="tableColumns"><span class="long">{{ long }}</span><span class="short">{{ short }}</span></InfoWord>
                    </th>
                    <th scope="col"><InfoWord term="tableColumns">Trend</InfoWord></th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="({ team, zone, form, difference, ...row }, index) in rows" :key="team.id" :class="{ 'is-zone-end': row.isZoneEnd, 'is-withdrawn': row.withdrawn }" @click="row.withdrawn || emit('select', team.id)">
                    <td><span class="rank" :class="zone && `bp-zone-${zone}`">{{ index + 1 }}</span></td>
                    <td class="team">
                        <component :is="row.withdrawn ? 'div' : 'button'" :type="row.withdrawn ? undefined : 'button'" class="team-cell">
                            <PlayerAvatar isTeam :name="team.name" :imageId="team.logoId" />
                            <span class="name">{{ team.shortName ?? team.name }}<small v-if="row.withdrawn">zurückgezogen</small></span>
                        </component>
                    </td>
                    <template v-if="row.withdrawn"><td>–</td><td class="strong">–</td><td>–</td><td>–</td><td /></template>
                    <template v-else>
                        <td>{{ row.games }}</td>
                        <td class="strong">{{ row.wins }}</td>
                        <td>{{ row.losses }}</td>
                        <td>
                            <button type="button" class="difference" :class="difference > 0 ? 'bp-value-up' : difference < 0 ? 'bp-value-down' : ''" @click.stop="toggle($event, `${formatScore(row.hits)} : ${formatScore(row.hitsAgainst)} Treffer`)">{{ difference > 0 ? '+' : '' }}{{ formatScore(difference) }}</button>
                        </td>
                        <td>
                            <span class="form">
                                <span v-for="(result, slot) in form" :key="slot" :class="result && `is-${result}`" :title="result ? (result === 'W' ? 'Sieg' : 'Niederlage') : undefined">{{ result ? (result === 'W' ? 'S' : 'N') : '' }}</span>
                            </span>
                        </td>
                    </template>
                </tr>
            </tbody>
        </table>
        <div v-if="slots && (slots.promotionSlots || slots.highlightTopSlots || slots.relegationSlots)" class="legend">
            <span v-if="slots.promotionSlots" class="bp-zone-promotion">Aufstieg in die 1. Liga</span>
            <span v-if="slots.highlightTopSlots > slots.promotionSlots" class="bp-zone-qualify">Final 4</span>
            <span v-if="slots.relegationSlots" class="bp-zone-relegation">Abstieg in die 2. Liga</span>
        </div>
    </div>
</template>

<style scoped>
.LeagueTable{
    overflow: hidden;
    border: 1px solid var(--bp-border);
    border-radius: 14px;
    background: var(--bp-surface);
}
table{
    width: 100%;
    border-spacing: 0;
}
th{
    padding: 8px 6px;
    border-bottom: 1px solid var(--bp-border);
    color: var(--bp-text-subtle);
    font-size: 11px;
    font-weight: 700;
    letter-spacing: .04em;
    text-transform: uppercase;
    white-space: nowrap;
}
.short{
    display: none;
}
td{
    padding: 6px;
    border-bottom: 1px solid var(--bp-border);
    color: var(--bp-text);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    text-align: center;
    white-space: nowrap;
}
tr:last-child td{
    border-bottom: 0;
}
.is-zone-end td{
    border-bottom: 1px dashed var(--bp-border-strong);
}
tbody tr:not(.is-withdrawn){
    cursor: pointer;
}
tbody tr:not(.is-withdrawn):hover{
    background: var(--bp-fill-soft);
}
th:first-child, td:first-child{
    padding-left: 8px;
}
th:last-child, td:last-child{
    padding-right: 12px;
}
.team{
    width: 100%;
    border-right: 1px solid var(--bp-border);
    text-align: left;
    white-space: normal;
}
.strong{
    color: var(--bp-text-strong);
    font-weight: 700;
}
.rank{
    color: var(--zone-color, var(--bp-text-strong));
    font-weight: 700;
}
.rank::after{
    content: var(--zone-marker, '');
    margin-left: 2px;
    font-size: 9px;
    vertical-align: .1em;
}
.team-cell{
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    --avatar-size: 44px;
}
.name{
    min-width: 0;
    color: var(--bp-text-strong);
    font-weight: 700;
    line-height: 1.2;
    overflow-wrap: anywhere;
}
.name small{
    display: block;
    color: var(--bp-text-muted);
    font-size: 11px;
    font-weight: 400;
}
.difference{
    padding: 4px 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-decoration: underline dotted;
    text-underline-offset: 3px;
}
.difference.bp-value-up{ color: var(--bp-success); }
.difference.bp-value-down{ color: var(--bp-danger); }

.form{
    display: flex;
    gap: 2px;
}
.form span{
    display: flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    border-radius: 3px;
    background: var(--bp-fill);
    color: white;
    font-size: 9px;
    font-weight: 700;
}
.form .is-W{ background: #1F9D55; }
.form .is-L{ background: #D64545; }

.legend{
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    padding: 8px 12px;
    border-top: 1px solid var(--bp-border);
    color: var(--bp-text-subtle);
    font-size: 12px;
}
.legend span::before{
    content: var(--zone-marker);
    margin-right: 4px;
    color: var(--zone-color);
}

/* Handy: alle Spalten passen ohne Wischen, lange Namen brechen um */
@media (width <= 900px){
    .long{
        display: none;
    }
    .short{
        display: inline;
    }
    th, td{
        padding-right: 4px;
        padding-left: 4px;
    }
    th:first-child, td:first-child{
        padding-left: 6px;
    }
    th:last-child, td:last-child{
        padding-right: 8px;
    }
    .team-cell{
        gap: 6px;
        /* 32px bei 360px Fensterbreite, hoechstens 44px ab 500px */
        --avatar-size: clamp(28px, calc(32px + (100vw - 360px) * .0857), 44px);
    }
    .name{
        font-size: 12px;
    }
    .form span{
        width: 14px;
        height: 14px;
        font-size: 8px;
    }
}
/* Ganz schmal: nur die letzten 3 Spiele */
@media (width <= 350px){
    .team-cell{
        --avatar-size: 24px;
    }
    .name{
        font-size: 10px;
    }
    .form span:nth-child(-n + 2){
        display: none;
    }
}
</style>
