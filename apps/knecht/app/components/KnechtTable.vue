<template>
  <div
    class="KnechtTable"
    :class="[`kn--${mode}`, { 'kn--upright': uprightField }]"
  >
    <div class="kn-board">
      <!-- Schwebendes Menue (drei Punkte), das Spielfeld bleibt in voller Breite -->
      <KnechtSideBar
        v-if="game.isStarted.value"
        :can-undo="undoEnabled"
        @undo="game.undo()"
        @scoreboard="sheet = 'scoreboard'"
        @timeline="sheet = 'timeline'"
        @menu="sheet = 'menu'"
        @special="sheet = 'special'"
      />

      <!-- Spielermodus: Handy liegt auf dem Tisch, jedes Team tippt an seinem Tischende.
                 Zwei Handys: gleiche Ansicht, das eigene Team immer unten und nichts gedreht (jedes Handy liest nur
                 ein Team). Ist das andere Team dran, sieht man den Stand, die Eingabe ist aber gesperrt.
                 Schiri im Hochformat: gleiche Aufteilung oben/unten, aber nichts gedreht (eine Person traegt fuer alle ein). -->
      <div
        v-if="mode === 'player' || uprightField"
        class="kn-field kn-field--player"
      >
        <KnechtPlayers
          :game="game"
          :team-index="topTeam"
          :rotated="!twoPhone && !uprightField"
          :compact="!isThrowing(topTeam)"
        />
        <div class="kn-end" :class="{ 'kn-end--target': isTarget(topTeam) }">
          <KnechtRack
            :game="game"
            :team-index="topTeam"
            direction="up"
            :is-target="isTarget(topTeam) && !waitingForOther"
            :owners="cupOwners.racks[topTeam]"
            :show-drinkers="!twoPhone"
          >
            <template #front
              ><KnechtControls
                v-if="isTarget(topTeam) && !waitingForOther"
                :game="game"
                :trickshot-active="sheet === 'trickshot'"
                :pro="proActive"
                :catch-ready="catchWindow?.team === getEnemy(topTeam)"
                @trickshot="openTrickshot"
            /></template>
          </KnechtRack>
        </div>
        <div
          class="kn-end"
          :class="{
            'kn-end--target': isTarget(bottomTeam),
            'kn-end--own': twoPhone,
          }"
        >
          <!-- Mehrere Handys, man ist selbst dran: Hinweis ueber den eigenen Bechern, nie ueber Becher oder Knoepfen des Gegners -->
          <transition name="kn-myturn">
            <div v-if="showMyTurn" class="kn-myturn">🎯 Du bist dran!</div>
          </transition>
          <KnechtRack
            :game="game"
            :team-index="bottomTeam"
            :direction="isTarget(bottomTeam) && flipsForThrower ? 'up' : 'down'"
            :is-target="isTarget(bottomTeam) && !waitingForOther"
            :rotated="isTarget(bottomTeam) && flipsForThrower"
            :owners="cupOwners.racks[bottomTeam]"
            show-drinkers
          >
            <template #front
              ><KnechtControls
                v-if="isTarget(bottomTeam) && !waitingForOther"
                :game="game"
                :trickshot-active="sheet === 'trickshot'"
                :pro="proActive"
                :catch-ready="catchWindow?.team === getEnemy(bottomTeam)"
                @trickshot="openTrickshot"
            /></template>
          </KnechtRack>
        </div>
        <KnechtPlayers
          :game="game"
          :team-index="bottomTeam"
          :class="{ 'kn-players--ready': waitingForOther && canTakeAny }"
          :compact="!isThrowing(bottomTeam)"
        />
        <!-- Zwei Handys, das andere Team ist dran: Feld sichtbar, aber nicht bedienbar -->
        <!-- Getroffenes Team: wer den Becher trinken muss -->
        <transition name="kn-drink">
          <div
            v-if="drinkNotice"
            :key="drinkNotice.id"
            class="kn-drink"
            :class="{ 'kn-drink--me': drinkNotice.me }"
          >
            {{ drinkNotice.text }}
          </div>
        </transition>
        <div v-if="waitingForOther" class="kn-wait">
          <div class="kn-wait-pill">{{ waitText }}</div>
        </div>
      </div>

      <!-- Schiedsrichter: Tisch von der Seite, quer -->
      <!-- Beide Tische in voller Hoehe, die Dreiecke stehen sich mittig gegenueber. Namen und Stand liegen oben als Leiste darueber. -->
      <div
        v-else
        class="kn-field kn-field--referee"
        :style="{
          gridTemplateColumns: `minmax(0, ${isTarget(leftTeam) ? 3 : 2}fr) minmax(0, ${isTarget(rightTeam) ? 3 : 2}fr)`,
        }"
      >
        <div
          v-for="teamIndex in [leftTeam, rightTeam]"
          :key="teamIndex"
          class="kn-end"
          :class="{ 'kn-end--target': isTarget(teamIndex) }"
        >
          <div class="kn-end-rack">
            <KnechtRack
              :game="game"
              :team-index="teamIndex"
              :direction="teamIndex === leftTeam ? 'left' : 'right'"
              :is-target="isTarget(teamIndex)"
              :owners="cupOwners.racks[teamIndex]"
              show-drinkers
            />
            <!-- Re-Rack, Bouncer, Trickshot beim werfenden Team, am Rand zum Ziel-Tisch (ueber dem ausgegrauten Dreieck):
                             das Ziel-Dreieck bleibt gross -->
            <div
              v-if="isTarget(getEnemy(teamIndex))"
              class="kn-end-controls"
              :class="
                teamIndex === leftTeam
                  ? 'kn-end-controls--right'
                  : 'kn-end-controls--left'
              "
            >
              <KnechtControls
                :game="game"
                :trickshot-active="sheet === 'trickshot'"
                :pro="proActive"
                :catch-ready="catchWindow?.team === teamIndex"
                @trickshot="openTrickshot"
              />
            </div>
          </div>
          <KnechtPlayers
            :game="game"
            :team-index="teamIndex"
            :compact="!isThrowing(teamIndex)"
          />
        </div>
      </div>

      <!-- Animation nach besonderen Aktionen (wie beim Bowling) -->
      <KnechtCelebration
        :celebration="game.celebration.value"
        :guard="game.celebrationGuard.value"
        :flipped="celebrationFlipped"
      />

      <!-- Knecht Pro: der letzte Ball des Zugs war ein Nullwurf und wurde vielleicht gefangen. Blockiert nichts:
                 der Knopf liegt auf dem wartenden Tisch und verschwindet mit dem naechsten Eintrag -->
      <button
        v-if="
          roundEndPending &&
          !game.pendingBall.value &&
          !game.pick.value &&
          !edgePrompt &&
          sheet !== 'trickshot'
        "
        type="button"
        class="kn-late-catch"
        :class="lateCatchPlace"
        @click="openTrickshot()"
      >
        <KnechtIcon name="trickshot" /> Gefangen? Trickshot
      </button>

      <!-- Knecht Pro: Details zur Kante, freiwillig, verschwindet von selbst -->
      <transition name="kn-edge">
        <div v-if="edgePrompt" class="kn-edge-overlay">
          <KnechtEdgeZoom
            :edge="edgePrompt.edge"
            :standing="edgePrompt.standing"
            :can-hit="edgeCanHit"
            :style="{
              transform: edgePrompt.flipped ? 'rotate(180deg)' : undefined,
            }"
            @update="setEdge"
            @inside="edgeIntoCup"
            @activity="restartEdgeTimer"
            @close="edgePrompt = null"
          />
        </div>
      </transition>

      <!-- Airball-Shots: je 3 Airballs eines Teams trinkt jede Person dieses Teams einen Shot -->
      <transition name="kn-confirm">
        <div
          v-if="shotTeam !== null && showsShot(shotTeam) && !game.isOver.value"
          class="kn-overlay kn-confirm kn-shot"
        >
          <div
            class="kn-confirm-card"
            :style="{
              transform:
                !twoPhone && mode === 'player' && shotTeam === topTeam
                  ? 'rotate(180deg)'
                  : undefined,
            }"
          >
            <div class="kn-confirm-icon kn-shot-icon">🥃</div>
            <div class="kn-confirm-title">Shot-Zeit!</div>
            <div class="kn-confirm-text">
              {{ airballs[shotTeam] }} Airballs von
              {{ getTeamName(game.match, shotTeam) }} –
              {{
                game.match.sides[shotTeam].players.length > 1
                  ? "jede Person aus dem Team trinkt"
                  : `${game.match.sides[shotTeam].players[0]!.name} trinkt`
              }}
              einen Shot.
            </div>
            <div class="kn-shot-actions">
              <button
                type="button"
                class="kn-menu-button kn-shot-button"
                @click="answerShot(shotTeam, false)"
              >
                <i class="pi pi-clock"></i> Später
              </button>
              <button
                type="button"
                class="kn-menu-button kn-menu-button--primary kn-shot-button"
                @click="answerShot(shotTeam, true)"
              >
                <i class="pi pi-check"></i> Getrunken
              </button>
            </div>
            <div class="kn-shot-hint">
              „Später“ setzt den Shot auf die Liste „Offene Shots“ auf der
              Webseite.
            </div>
          </div>
        </div>
      </transition>

      <!-- Lobby-Spiel: Feld steht schon, "Wer faengt an?" als Popup (Team waehlen oder Schnick-Schnack-Schnuck, gleiches Ergebnis auf allen Handys) -->
      <KnechtRpsPopup
        v-if="rpsVisible"
        :match="game.match"
        :seed="live?.binding?.id ?? ''"
        :started-team="game.startTeamIndex.value"
        @decided="onRpsDecided"
        @done="onRpsDone"
        @back="$emit('lobby')"
      />

      <!-- Wer faengt an? -->
      <div v-if="!game.isStarted.value && !lobbyStart" class="kn-overlay">
        <button
          v-if="live"
          type="button"
          class="kn-live-chip"
          @click="sheet = 'live'"
        >
          <span
            class="kn-live-dot"
            :class="{ 'kn-live-dot--off': live.status !== 'live' }"
          ></span>
          <template v-if="live.status === 'off'"
            >Live &amp; mehrere Handys</template
          >
          <template v-else-if="live.binding"
            >Live · PIN {{ live.binding.code }} für weitere Handys</template
          >
          <template v-else>Live</template>
        </button>
        <!-- Handy gehoert einem Spieler/Tischende (Lobby oder per PIN beigetreten): Farben sind schon gewaehlt -->
        <KnechtStartTeam
          :match="game.match"
          :skip-colors="typeof live?.binding?.side === 'number'"
          @start="startGame"
          @cancel="
            isFromLobby
              ? $emit('lobby')
              : multiDevice
                ? confirmAbort()
                : $emit('exit')
          "
        />
      </div>

      <!-- Pause -->
      <!-- Pause: ein Handy - Tippen irgendwo geht weiter. Mehrere Handys: weiter erst, wenn alle bereit sind. -->
      <div
        v-if="paused"
        class="kn-overlay"
        :class="{ 'kn-pause-tap': !multiDevice }"
        @click="!multiDevice && resumeGame()"
      >
        <div class="kn-pause-card">
          <div class="kn-pause-title">⏸ Pause</div>
          <div v-if="multiDevice && pausedBy" class="kn-pause-by">
            {{ pausedBy }} hat pausiert
          </div>
          <div class="kn-pause-score">
            {{ getTeamName(game.match, 0) }} {{ formatPoints(teamPoints[0]) }} :
            {{ formatPoints(teamPoints[1]) }} {{ getTeamName(game.match, 1) }}
          </div>
          <template v-if="multiDevice">
            <button
              v-if="!iAmPauseReady"
              type="button"
              class="kn-menu-button kn-menu-button--primary"
              @click="setPauseReady(true)"
            >
              Bereit
            </button>
            <button
              v-else
              type="button"
              class="kn-menu-button"
              @click="setPauseReady(false)"
            >
              Doch nicht bereit
            </button>
            <div class="kn-pause-by">{{ pauseWaitText }}</div>
          </template>
          <div v-else class="kn-pause-hint">Tippen zum Weiterspielen</div>
        </div>
      </div>

      <!-- Sicherheitsabfrage (Spiel abbrechen, Deathcup) -->
      <transition name="kn-confirm">
        <div
          v-if="confirmDialog"
          class="kn-overlay kn-confirm"
          @click.self="confirmDialog = null"
        >
          <div
            class="kn-confirm-card"
            :style="{ transform: sheetFlipped ? 'rotate(180deg)' : undefined }"
          >
            <div class="kn-confirm-icon">
              <KnechtIcon :name="confirmDialog.icon" />
            </div>
            <div class="kn-confirm-title">{{ confirmDialog.title }}</div>
            <div class="kn-confirm-text">{{ confirmDialog.text }}</div>
            <div class="kn-confirm-actions">
              <button
                type="button"
                class="kn-menu-button"
                @click="confirmDialog = null"
              >
                Zurück
              </button>
              <button
                type="button"
                class="kn-menu-button kn-menu-button--primary"
                @click="
                  confirmDialog.action();
                  confirmDialog = null;
                "
              >
                {{ confirmDialog.confirmLabel }}
              </button>
            </div>
          </div>
        </div>
      </transition>

      <!-- Sheets -->
      <KnechtSheet
        :visible="sheet === 'scoreboard'"
        title="Punktestand"
        :flipped="sheetFlipped"
        @update:visible="sheet = null"
      >
        <KnechtScoreboard :match="game.match" :state="game.state.value" />
      </KnechtSheet>

      <KnechtSheet
        :visible="sheet === 'timeline'"
        title="Spielverlauf"
        subtitle="Neueste Würfe oben · antippen zum Korrigieren"
        :flipped="sheetFlipped"
        @update:visible="sheet = null"
      >
        <KnechtTimeline
          :match="game.match"
          :state="game.state.value"
          newest-first
          editable
          @edit="openTurnEditor"
        />
      </KnechtSheet>

      <!-- Eintrag korrigieren, auch waehrend des Spiels -->
      <KnechtSheet
        :visible="sheet === 'edit'"
        title="Eintrag korrigieren"
        subtitle="Spätere Würfe werden wenn nötig angepasst"
        :flipped="sheetFlipped"
        @update:visible="sheet = editTurn = null"
      >
        <KnechtTurnEditor
          v-if="editTurn !== null"
          :game="game"
          :turn-index="editTurn"
          @done="
            sheet = 'timeline';
            editTurn = null;
          "
        />
      </KnechtSheet>

      <KnechtSheet
        :visible="sheet === 'trickshot'"
        title="Trickshot"
        :subtitle="`${throwerName} hat verfehlt – wer hat den Ball gefangen?`"
        :flipped="sheetFlipped"
        @update:visible="sheet = null"
      >
        <div class="kn-menu-list">
          <button
            v-for="(player, playerIndex) in activeTeam.players"
            :key="playerIndex"
            type="button"
            class="kn-menu-button"
            @click="catchTrickshot(playerIndex)"
          >
            <KnechtIcon name="trickshot" /> {{ player.name }} hat gefangen
          </button>
        </div>
      </KnechtSheet>

      <!-- Sonderaktionen: alles, was man im Spiel eintragen muss, direkt vom Spielfeld (Knopf mit der Fahne) -->
      <KnechtSheet
        :visible="sheet === 'special'"
        title="Sonderaktion"
        subtitle="Was ist passiert?"
        :flipped="sheetFlipped"
        @update:visible="sheet = null"
      >
        <div class="kn-menu-list">
          <!-- Verwarnung gibt nur der Schiri -->
          <button
            v-if="mode === 'referee'"
            type="button"
            class="kn-menu-button kn-special-button"
            @click="sheet = 'warning'"
          >
            <KnechtIcon name="penalty" />
            <span
              >Verwarnung
              <small>z. B. Ellenbogen-Call · kostet keinen Becher</small></span
            >
          </button>
          <button
            type="button"
            class="kn-menu-button kn-special-button"
            @click="sheet = 'penaltyCup'"
          >
            <KnechtIcon name="penalty" />
            <span
              >Strafbier
              <small
                >z. B. Ellenbogen-Call, irregulärer Eingriff · ein eigener
                Becher vom Tisch</small
              ></span
            >
          </button>
          <button
            type="button"
            class="kn-menu-button kn-special-button"
            @click="sheet = 'ownCup'"
          >
            <KnechtIcon name="owncup" />
            <span
              >Eigene Becher umgeworfen
              <small>Zählen für den Gegner</small></span
            >
          </button>
          <button
            type="button"
            class="kn-menu-button kn-menu-button--danger kn-special-button"
            @click="confirmDeathcup"
          >
            <KnechtIcon name="deathcup" />
            <span
              >Deathcup von {{ throwerName }}
              <small>Spiel endet sofort</small></span
            >
          </button>
        </div>
      </KnechtSheet>

      <KnechtSheet
        :visible="sheet === 'warning'"
        title="Verwarnung"
        :flipped="sheetFlipped"
        @update:visible="sheet = null"
      >
        <KnechtElbow
          v-if="sheet === 'warning'"
          :game="game"
          card="yellow"
          @done="sheet = null"
        />
      </KnechtSheet>
      <KnechtSheet
        :visible="sheet === 'penaltyCup'"
        title="Strafbier"
        :flipped="sheetFlipped"
        @update:visible="sheet = null"
      >
        <KnechtElbow
          v-if="sheet === 'penaltyCup'"
          :game="game"
          card="red"
          @done="sheet = null"
        />
      </KnechtSheet>

      <KnechtSheet
        :visible="sheet === 'ownCup'"
        title="Eigene Becher runter"
        :flipped="sheetFlipped"
        @update:visible="sheet = null"
      >
        <KnechtOwnCup :game="game" @done="sheet = null" />
      </KnechtSheet>

      <KnechtSheet
        :visible="sheet === 'live'"
        title="Live & mehrere Handys"
        :flipped="sheetFlipped"
        @update:visible="sheet = null"
      >
        <KnechtLivePanel
          :live="live"
          :match="game.match"
          :referee="mode === 'referee'"
          @action="onLiveAction"
        />
      </KnechtSheet>

      <KnechtSheet
        :visible="sheet === 'menu'"
        title="Einstellungen"
        :flipped="sheetFlipped"
        @update:visible="sheet = null"
      >
        <div class="kn-menu-list">
          <!-- Einheitlich: Auswahl als Segmente, An/Aus als Schalter (Zustand immer sichtbar), Aktionen als Knoepfe -->
          <div class="kn-menu-label">Modus</div>
          <SegmentTabs
            v-if="!twoPhone"
            :model-value="modeSetting"
            :options="MODE_OPTIONS"
            label="Modus"
            @update:model-value="setMode"
          />
          <div v-if="twoPhone" class="kn-menu-hint">
            Mit mehreren Handys immer Spieler-Modus, außer dieses Handy trägt
            für alle ein (unten)
          </div>
          <div v-else-if="modeSetting === 'auto'" class="kn-menu-hint">
            Hochkant = Spieler, quer = Schiedsrichter
          </div>
          <div v-else-if="modeSetting === 'referee'" class="kn-menu-hint">
            Quer: Tisch von der Seite · hochkant: Feld oben/unten, alles richtig
            herum
          </div>

          <div class="kn-menu-label">Anzeige & Rückmeldung</div>
          <button
            v-if="fullscreenSupported"
            type="button"
            role="switch"
            class="kn-menu-toggle"
            :aria-checked="fullscreen"
            @click="toggleFullscreen"
          >
            <i class="pi pi-window-maximize"></i>
            <span class="kn-menu-toggle-text">Vollbild</span>
            <span class="kn-menu-switch" aria-hidden="true"></span>
          </button>
          <button
            type="button"
            role="switch"
            class="kn-menu-toggle"
            :aria-checked="!game.sound.isMuted.value"
            @click="game.sound.toggleMute()"
          >
            <i class="pi pi-volume-up"></i>
            <span class="kn-menu-toggle-text">Ton</span>
            <span class="kn-menu-switch" aria-hidden="true"></span>
          </button>
          <button
            v-if="vibrationSupported"
            type="button"
            role="switch"
            class="kn-menu-toggle"
            :aria-checked="vibrationEnabled"
            @click="toggleVibration"
          >
            <i class="pi pi-mobile"></i>
            <span class="kn-menu-toggle-text">Vibration</span>
            <span class="kn-menu-switch" aria-hidden="true"></span>
          </button>
          <!-- Wie dieses Handy das Spiel zeigt und trackt: je Modus eingestellt, unabhaengig von anderen Handys -->
          <div class="kn-menu-label">
            {{ mode === "player" ? "Spieler" : "Schiri" }}-Modus · nur dieses
            Handy
          </div>
          <div class="kn-menu-sublabel">Animationen</div>
          <SegmentTabs
            :model-value="animationLevel"
            :options="ANIMATION_OPTIONS"
            label="Animationen"
            @update:model-value="setAnimationLevel"
          />
          <div class="kn-menu-hint">
            {{
              animationLevel === "all"
                ? "Bei jeder Aktion"
                : animationLevel === "special"
                  ? "Nur Bombe, Bouncer, Trickshot, Balls Back, Heaten Up, On Fire & Formationen"
                  : "Keine großen Animationen"
            }}
          </div>
          <button
            v-if="proAvailable"
            type="button"
            role="switch"
            class="kn-menu-toggle"
            :aria-checked="proEnabled"
            @click="toggleProMode"
          >
            <KnechtIcon name="miss" />
            <span class="kn-menu-toggle-text"
              >Knecht Pro
              <small
                >Tipp knapp neben einen Becher: Nahansicht der Kante · Trickshot
                erst nach einem Nullwurf</small
              ></span
            >
            <span class="kn-menu-switch" aria-hidden="true"></span>
          </button>

          <div class="kn-menu-label">Tisch</div>
          <!-- Becherfarben gehoeren zum Spiel: gelten auf allen Handys -->
          <button type="button" class="kn-menu-button" @click="swapColors">
            <i class="pi pi-palette"></i> Becherfarben tauschen
          </button>
          <button
            v-if="!twoPhone"
            type="button"
            class="kn-menu-button"
            @click="swapSides"
          >
            <i class="pi pi-sync"></i> Seiten tauschen
          </button>
          <div v-if="!twoPhone" class="kn-menu-hint">
            {{
              mode === "player"
                ? "Oder einfach das Handy auf dem Tisch umdrehen"
                : "Oder das Handy umdrehen, wenn du auf die andere Tischseite gehst"
            }}
          </div>

          <!-- Fuer alle eintragen: dieses Handy uebernimmt den ganzen Tisch (auch Schiri-Modus), die anderen sehen das -->
          <template v-if="multiDevice">
            <div class="kn-menu-label">Mehrere Handys</div>
            <button
              type="button"
              role="switch"
              class="kn-menu-toggle"
              :aria-checked="tracksAll"
              :disabled="!!otherTracker"
              @click="toggleTrackAll"
            >
              <i class="pi pi-lock-open"></i>
              <span class="kn-menu-toggle-text"
                >Für alle eintragen
                <small>{{
                  otherTracker
                    ? `${getDeviceName(otherTracker)} trägt schon für alle ein`
                    : "Ein Handy für den ganzen Tisch, auch Schiri-Modus. Die anderen Handys schauen nur zu."
                }}</small></span
              >
              <span class="kn-menu-switch" aria-hidden="true"></span>
            </button>
          </template>

          <div class="kn-menu-label">Spiel</div>
          <button
            v-if="live"
            type="button"
            class="kn-menu-button"
            @click="sheet = 'live'"
          >
            <span
              class="kn-live-dot"
              :class="{ 'kn-live-dot--off': live.status !== 'live' }"
            ></span>
            {{
              live.status === "off"
                ? "Live & mehrere Handys"
                : live.binding
                  ? `Live · PIN ${live.binding.code}`
                  : "Live"
            }}
          </button>
          <button type="button" class="kn-menu-button" @click="pause">
            <i class="pi pi-pause"></i> Pause
          </button>
          <button type="button" class="kn-menu-button" @click="$emit('leave')">
            <i class="pi pi-sign-out"></i> Zur Webseite (Spiel bleibt
            gespeichert)
          </button>
          <button
            v-if="multiDevice"
            type="button"
            class="kn-menu-button"
            @click="emit('live', { type: 'leave' })"
          >
            <i class="pi pi-sign-out"></i> Dieses Handy abmelden (Spiel läuft
            auf den anderen weiter)
          </button>
          <button
            type="button"
            class="kn-menu-button kn-menu-button--danger"
            @click="confirmAbort"
          >
            <i class="pi pi-times"></i> Spiel abbrechen{{
              multiDevice ? " (für alle)" : ""
            }}
          </button>
        </div>
      </KnechtSheet>
    </div>

    <!-- Wo der Ball gelandet ist (Bildschirmkoordinaten, ausserhalb des gedrehten Feldes) -->
    <span
      v-if="game.ballMark.value"
      :key="game.ballMark.value.id"
      class="kn-ball"
      :class="`kn-ball--${game.ballMark.value.kind}`"
      :style="{
        left: `${game.ballMark.value.x}px`,
        top: `${game.ballMark.value.y}px`,
        '--kn-ball-size': `${game.ballMark.value.size}px`,
      }"
    ></span>

    <!-- Spielende -->
    <KnechtGameOver
      v-if="game.isOver.value"
      :game="game"
      :has-referee="hasReferee"
      :undo-allowed="lastEntryIsMine"
      :locked-text="savingText"
      :save="save"
    />
  </div>
</template>

<script setup lang="ts">
import {
  canDeviceEnter,
  countAirballs,
  getHittableCups,
  getTeamDevice,
  getTeamPoints,
  getTrackerDevice,
  isBindingTaken,
  type EdgeHit,
  type KnechtAction,
  type LiveDeviceBinding,
  type LiveState,
  type TeamIndex,
} from "@bipo/shared";
import { useToast } from "primevue/usetoast";

const props = defineProps<{
  match: KnechtMatch;
  startSide: TeamIndex | null;
  actions: KnechtAction[];
  hadReferee: boolean;
  live: LiveInfo; // Zuschauer und mehrere Handys
  save: (referee: string | null, isRematch: boolean) => Promise<unknown>;
  savingText?: string; // ein anderes Handy traegt gerade ein
  isFromLobby?: boolean; // aus der Lobby gestartet: Zurueck fuehrt dorthin
  isInitiallyPaused?: boolean; // pausiert verlassen: beim Fortsetzen erst nach einem Tipp weiter
  initialClock?: TurnClock; // fortgesetztes Spiel: laufende Uhren der Werfer
}>();

const emit = defineEmits<{
  exit: []; // abbrechen, Spiel verwerfen
  lobby: []; // vor dem Start zurueck in die Lobby (fuer alle)
  leave: []; // zur Webseite, Spiel bleibt gespeichert
  change: [
    progress: Pick<
      StoredKnechtGame,
      "startSide" | "actions" | "hasReferee" | "isPaused" | "clock"
    >,
  ];
  live: [action: LiveAction];
}>();

const game = useKnechtGame(
  props.match,
  props.startSide,
  props.actions,
  props.initialClock,
);
const toast = useToast();
const api = useApi();

// ─── Einstellungen (bleiben fuer das naechste Spiel erhalten) ───
// v2: einmalig alle auf Auto zuruecksetzen (fruehere Versionen haben jede Wahl dauerhaft gespeichert)
const MODE_KEY = "bipo_knecht_mode_v2";
const MODE_OPTIONS: { label: string; value: ModeSetting }[] = [
  { label: "Auto", value: "auto" },
  { label: "Spieler", value: "player" },
  { label: "Schiri", value: "referee" },
];

// Auto: der Modus folgt der Bildschirm-Orientierung (hochkant = Spieler, quer = Schiedsrichter)
type ModeSetting = KnechtMode | "auto";
const storedMode = readSetting(MODE_KEY);
const modeSetting = ref<ModeSetting>(
  storedMode === "referee" || storedMode === "player" ? storedMode : "auto",
);
const swapped = ref(false);
// Mehrere Handys (siehe liveDevices.ts): jedes traegt fuer einen Spieler oder ein Tischende ein
const devices = computed(() => props.live.devices);
const myDevice = computed(
  () =>
    devices.value.find(
      (device) => device.id === props.live.binding?.deviceId,
    ) ?? null,
);
const multiDevice = computed(
  () => devices.value.length > 1 && !!myDevice.value,
);
// Nur Spielermodus: dieses Handy liegt am Tischende phoneSide und zeigt die Becher des Gegners
const phoneSide = computed(() =>
  multiDevice.value ? myDevice.value!.side : null,
);
const myPlayer = computed(() =>
  multiDevice.value ? myDevice.value!.position : null,
);
const twoPhone = computed(() => phoneSide.value === 0 || phoneSide.value === 1);
const hasReferee = ref(props.hadReferee);
const paused = ref(!!props.isInitiallyPaused && props.startSide !== null);
const pauseReady = ref<string[]>([]); // mehrere Handys: wer nach der Pause bereit ist
const pausedBy = ref<string | null>(null); // mehrere Handys: wer pausiert hat
const { name: profileName } = useProfile();
const sheet = ref<
  | "scoreboard"
  | "timeline"
  | "edit"
  | "live"
  | "menu"
  | "special"
  | "trickshot"
  | "ownCup"
  | "warning"
  | "penaltyCup"
  | null
>(null);
const editTurn = ref<number | null>(null);
const openTurnEditor = (turnIndex: number) => {
  // Der Ball auf dem Feld ginge beim Uebernehmen der Korrektur verloren: vorher eintragen
  game.settlePending();
  editTurn.value = turnIndex;
  sheet.value = "edit";
};

const setMode = (value: ModeSetting) => {
  modeSetting.value = value;
  writeSetting(MODE_KEY, value);
  // Keine Sperre mehr: Schiri geht quer und hochkant (hochkant: Feld oben/unten, nichts gedreht)
  unlockOrientation();
  // Menue bleibt offen: Schalter wie Knecht Pro (nur Schiri) erscheinen sofort sichtbar
};

// ─── Vollbild (z.B. zwischendurch verlassen, um Nachrichten zu schreiben) ───
const fullscreenSupported = isFullscreenSupported();
const fullscreen = ref(isFullscreen());
const onFullscreenChange = () => {
  fullscreen.value = isFullscreen();
};
const toggleFullscreen = () => {
  if (fullscreen.value) exitFullscreen();
  else enterFullscreen(true);
  sheet.value = null;
};

const emitChange = () =>
  emit("change", {
    startSide: game.startTeamIndex.value,
    actions: game.actions.value,
    hasReferee: hasReferee.value,
    isPaused: paused.value,
    clock: game.clock.value,
  });

const swapSides = () => {
  swapped.value = !swapped.value;
  sheet.value = null;
};

const swapColors = () => {
  swapCupColors(game.match);
  sheet.value = null;
  // Speichern und ans andere Handy/den Ticker schicken (Farben gehoeren zum Spiel)
  emitChange();
};

// Seiten durch Drehen:
// - Spielermodus: das Handy liegt flach, Umdrehen bringt die Seiten von selbst zum richtigen Team.
//   Kein automatischer Tausch (der hat das Umdrehen wieder rueckgaengig gemacht, Nutzertest).
// - Schiri-Modus: der Schiri haelt das Handy quer. Geht er auf die andere Tischseite und dreht das Handy,
//   dreht das System das Bild mit (Querformat links <-> rechts) - links und rechts muessen dann tauschen.
const onScreenTurn = () => {
  const type = screen.orientation?.type ?? "";
  if (
    !type.startsWith("landscape") ||
    mode.value !== "referee" ||
    !game.isStarted.value ||
    game.isOver.value
  ) {
    lastLandscape = type.startsWith("landscape") ? type : lastLandscape;
    return;
  }
  if (lastLandscape && lastLandscape !== type) {
    swapSides();
    toast.add({ severity: "info", summary: "Seiten getauscht", life: 1500 });
  }
  lastLandscape = type;
};
let lastLandscape: string | null = screen.orientation?.type?.startsWith(
  "landscape",
)
  ? screen.orientation.type
  : null;

const pause = () => {
  pausedBy.value = profileName.value ?? myDevice.value?.name ?? null;
  paused.value = true;
  pauseReady.value = [];
  sheet.value = null;
};

// Weiter nach der Pause. Mehrere Handys: jedes drueckt "Bereit", sind alle bereit, geht es fuer alle weiter.
const resumeGame = () => {
  paused.value = false;
  pauseReady.value = [];
};
const myLiveId = computed(() => props.live.binding?.deviceId ?? null);
const iAmPauseReady = computed(
  () => !!myLiveId.value && pauseReady.value.includes(myLiveId.value),
);
const setPauseReady = (ready: boolean) => {
  const id = myLiveId.value;
  if (!id) return;
  pauseReady.value = ready
    ? [...new Set([...pauseReady.value, id])]
    : pauseReady.value.filter((entry) => entry !== id);
};
const pauseWaitText = computed(() => {
  const waiting = devices.value.filter(
    (device) => !pauseReady.value.includes(device.id),
  );
  if (!waiting.length) return "Alle bereit – weiter geht’s";
  const names = waiting.map((device) =>
    device.id === myLiveId.value ? "dich" : getDeviceName(device),
  );
  return `Warte auf ${names.join(", ")}`;
});
watch([pauseReady, devices, paused], () => {
  if (!paused.value || !multiDevice.value || !devices.value.length) return;
  if (devices.value.every((device) => pauseReady.value.includes(device.id)))
    resumeGame();
});

// Schiedsrichter haelt das Handy quer. Dreht der Browser nicht mit, dreht der Knecht das Feld selbst.
const orientationQuery = window.matchMedia("(orientation: portrait)");
const isPortrait = ref(orientationQuery.matches);
const onOrientationChange = (event: MediaQueryListEvent) => {
  isPortrait.value = event.matches;
};
// Zwei Handys gehen nur im Spielermodus (jedes Handy liegt an einem Tischende)
const mode = computed<KnechtMode>(() =>
  twoPhone.value
    ? "player"
    : modeSetting.value === "auto"
      ? isPortrait.value
        ? "player"
        : "referee"
      : modeSetting.value,
);
// Animationen sind je Modus eingestellt (Spieler: alle, Schiri: nur besondere)
watch(
  mode,
  (value) => {
    animationMode.value = value;
  },
  { immediate: true },
);
// Schiri im Hochformat: Feld oben/unten, nichts gedreht (frueher wurde das Querformat-Feld um 90 Grad gedreht)
const uprightField = computed(
  () => mode.value === "referee" && isPortrait.value,
);
// Spielermodus auf einem gemeinsamen Handy: das werfende Team unten liest sein Feld von der anderen Tischseite
const flipsForThrower = computed(() => !twoPhone.value && !uprightField.value);
// Schiedsrichter-Modus genutzt: am Ende nach dem Namen fragen
watch(
  mode,
  (value) => {
    if (value === "referee") hasReferee.value = true;
  },
  { immediate: true },
);

// ─── Feld ───
const state = computed(() => game.state.value);
const teamPoints = computed(() => getTeamPoints(state.value));

// Spielermodus: Team 1 (rot) steht unten, getauscht oben. Schiedsrichter: Team 1 wirft von links.
// Am Tischende eines Teams stehen dessen Becher und (im Spielermodus) dessen Spieler.
// Zwei Handys: das eigene Team liegt unten
const bottomTeam = computed<TeamIndex>(
  () => phoneSide.value ?? (swapped.value ? 1 : 0),
);
const topTeam = computed(() => getEnemy(bottomTeam.value));
const leftTeam = computed<TeamIndex>(() => (swapped.value ? 1 : 0));
const rightTeam = computed(() => getEnemy(leftTeam.value));

const isThrowing = (teamIndex: TeamIndex) =>
  game.isStarted.value &&
  state.value.status === "playing" &&
  state.value.activeTeamIndex === teamIndex;
const isTarget = (teamIndex: TeamIndex) =>
  game.isStarted.value &&
  state.value.status === "playing" &&
  state.value.activeTeamIndex !== teamIndex;

const activeTeam = computed(
  () => game.match.sides[state.value.activeTeamIndex],
);
const throwerName = computed(() =>
  getPlayerName(
    game.match,
    state.value.activeTeamIndex,
    game.selectedPlayer.value,
  ),
);

// Sheets und Banner zeigen zum werfenden Team (Spielermodus, Team am oberen Tischende)
const sheetFlipped = computed(
  () =>
    !twoPhone.value &&
    mode.value === "player" &&
    state.value.activeTeamIndex === topTeam.value,
);
// Animation zum Team, das geworfen hat (nicht zum Team, das danach dran ist)
const celebrationFlipped = computed(
  () =>
    !twoPhone.value &&
    mode.value === "player" &&
    game.celebration.value?.teamIndex === topTeam.value,
);
// Mehrere Handys: eintragen nur fuer die eigenen Spieler (und Spieler, die kein Handy abdeckt).
// Traegt ein Handy fuer alle ein (Bindung "ganzer Tisch"), ist es wie ein einzelnes Handy, die anderen schauen zu.
const tracker = computed(() => getTrackerDevice(devices.value));
const tracksAll = computed(
  () => multiDevice.value && myDevice.value?.side === null,
);
const otherTracker = computed(() =>
  tracker.value && tracker.value.id !== myDevice.value?.id
    ? tracker.value
    : null,
);
const canEnter = (team: TeamIndex, player: number) =>
  !twoPhone.value ||
  canDeviceEnter(devices.value, myLiveId.value, team, player);
const isMyThrow = computed(() =>
  game.allowedThrowers.value.some((player) =>
    canEnter(state.value.activeTeamIndex, player),
  ),
);
const waitingForOther = computed(
  () =>
    twoPhone.value &&
    game.isStarted.value &&
    state.value.status === "playing" &&
    !isMyThrow.value,
);
// Der Mitspieler wirft an seinem Handy noch weiter (On Fire): den eigenen Ball kann man schon in der Hand haben
const canTakeAny = computed(() =>
  activeTeam.value.players.some((_, player) => game.canTakeBall(player)),
);
const waitText = computed(() => {
  if (otherTracker.value)
    return `🎯 ${getDeviceName(otherTracker.value)} trägt gerade für alle ein`;
  const team = state.value.activeTeamIndex;
  const names = game.allowedThrowers.value
    .map((player) => game.match.sides[team].players[player]?.name)
    .filter(Boolean);
  const who =
    names.length && game.match.sides[team].players.length > 1
      ? names.join(" & ")
      : getTeamName(game.match, team);
  return `${who} ${names.length > 1 ? "sind" : "ist"} dran · Eingabe an einem anderen Handy`;
});
// Werfer auswaehlen nur unter den Spielern, fuer die dieses Handy eintraegt
watch(
  () => [twoPhone.value, devices.value] as const,
  () => {
    game.setInputFilter(twoPhone.value ? canEnter : null);
  },
  { immediate: true },
);
// Rueckgaengig nur fuer eigene Eintraege (sonst nimmt man den Wurf eines anderen Handys zurueck)
const lastEntryIsMine = computed(() => {
  const actions = game.actions.value;
  const last = actions.at(-1);
  if (!twoPhone.value || !last) return true;
  const before = game.getStateAfter(actions.length - 1);
  const team = "team" in last ? last.team : before.activeTeamIndex;
  const players =
    "player" in last
      ? [last.player]
      : game.match.sides[team].players.map((_, index) => index);
  return players.some((player) => canEnter(team, player));
});
const undoEnabled = computed(
  () =>
    game.canUndo.value &&
    (lastEntryIsMine.value || !!game.pick.value || !!game.pendingBall.value),
);
// Kurz vibrieren und Hinweis zeigen, wenn man selbst dran ist (verschwindet nach kurzer Zeit)
const showMyTurn = ref(false);
let myTurnTimer: ReturnType<typeof setTimeout> | null = null;
watch(
  () =>
    twoPhone.value &&
    isMyThrow.value &&
    game.isStarted.value &&
    state.value.status === "playing",
  (mine, before) => {
    if (myTurnTimer) clearTimeout(myTurnTimer);
    showMyTurn.value = mine;
    if (!mine) return;
    if (!before && myPlayer.value !== null) vibratePattern(80);
    myTurnTimer = setTimeout(() => {
      showMyTurn.value = false;
    }, 2500);
  },
);
// ─── Mehrere Handys: Werfer auf den getroffenen Bechern, Trinker fuer das getroffene Team ───
// Alle Modi: Werfer auf dem Becherplatz, darunter wer trinkt. Den Hinweis "... trinkt" gibt es nur mit mehreren
// Handys (auf einem gemeinsamen Handy wuerde er die Becher verdecken, auf die gerade geworfen wird).
const cupOwners = computed(() => getCupOwners(state.value));
const drinkNotice = ref<{ id: number; text: string; me: boolean } | null>(null);
let drinkTimer: ReturnType<typeof setTimeout> | null = null;
let knownRemovals = cupOwners.value.removals.length;
watch(
  () => cupOwners.value.removals,
  (removals) => {
    if (!twoPhone.value) {
      knownRemovals = removals.length;
      return;
    }
    const fresh = removals
      .slice(knownRemovals)
      .filter((removal) => removal.rackTeam === phoneSide.value);
    knownRemovals = removals.length;
    if (!fresh.length || !game.isStarted.value) return;
    const team = game.match.sides[phoneSide.value!];
    const me =
      myPlayer.value !== null &&
      fresh.some((removal) => removal.drinker === myPlayer.value);
    const names = [
      ...new Set(
        fresh.map((removal) =>
          removal.drinker === myPlayer.value
            ? "Du"
            : (team.players[removal.drinker]?.name ?? ""),
        ),
      ),
    ];
    const cups = fresh.length === 1 ? "den Becher" : `${fresh.length} Becher`;
    drinkNotice.value = {
      id: Date.now(),
      me,
      text: `🍺 ${names.join(" & ")} ${names.length === 1 && names[0] === "Du" ? "trinkst" : names.length > 1 ? "trinken" : "trinkt"} ${cups}`,
    };
    if (me) vibratePattern([120, 60, 120]);
    if (drinkTimer) clearTimeout(drinkTimer);
    drinkTimer = setTimeout(() => {
      drinkNotice.value = null;
    }, 4500);
  },
);

// Fuer alle eintragen an/aus. Der bisherige Platz wird gemerkt, damit "aus" dorthin zurueckfuehrt.
const PREVIOUS_BINDING_KEY = "bipo_knecht_previous_binding";
const toggleTrackAll = () => {
  const me = myDevice.value;
  const liveId = props.live.binding?.id;
  if (!me || !liveId || otherTracker.value) return;
  sheet.value = null;
  if (me.side !== null) {
    writeSetting(
      PREVIOUS_BINDING_KEY,
      toStableJson({ liveId, side: me.side, position: me.position }),
    );
    emit("live", { type: "bind", binding: { side: null, position: null } });
    return;
  }
  // Zurueck auf den gemerkten Platz, sonst auf den ersten freien Spieler
  const places: LiveDeviceBinding[] = ([0, 1] as const).flatMap((side) => [
    ...game.match.sides[side].players.map((_, position) => ({
      side,
      position,
    })),
    { side, position: null },
  ]);
  const free = places.filter(
    (place) => !isBindingTaken(devices.value, place, me.id),
  );
  const stored = readSetting(PREVIOUS_BINDING_KEY);
  const target =
    free.find((place) => toStableJson({ liveId, ...place }) === stored) ??
    free[0];
  if (target) emit("live", { type: "bind", binding: target });
};

// Ein anderes Handy traegt jetzt (nicht mehr) fuer alle ein
watch(
  () => otherTracker.value?.id ?? null,
  (id, before) => {
    if (id && id !== before)
      toast.add({
        severity: "info",
        summary: `${getDeviceName(otherTracker.value)} trägt jetzt für alle ein`,
        detail: "Dieses Handy zeigt nur noch den Spielstand.",
        life: 4000,
      });
    else if (!id && before && multiDevice.value)
      toast.add({
        severity: "info",
        summary: "Jedes Handy trägt wieder selbst ein",
        life: 3000,
      });
  },
);

// Live-Panel: Handy wechseln/abmelden schliesst das Menue
const onLiveAction = (action: LiveAction) => {
  if (action.type === "stop" || action.type === "leave") sheet.value = null;
  emit("live", action);
};

// "Shot-Zeit" zeigt nur ein Handy je Team (sonst landet "Spaeter" mehrfach auf der Liste)
const showsShot = (team: number) =>
  !multiDevice.value ||
  getTeamDevice(devices.value, team)?.id === myDevice.value?.id;

// ─── Knecht Pro: genaue Kanten nach einem Kanten-Nullwurf ───
// Je Modus und Handy eingestellt (wie die Animationen): in beiden Modi standardmaessig aus.
// Nur wenn dieses Handy den ganzen Tisch eintraegt (ein Handy, oder "fuer alle eintragen").
const PRO_KEYS: Record<KnechtMode, string> = {
  referee: "bipo_knecht_pro",
  player: "bipo_knecht_pro_player",
};
// Gespeichert wird nur ein eigener Schalter-Tipp. Ohne gespeicherten Wert gilt "aus", auch fuer Schiris, die Pro frueher nur per Voreinstellung hatten
const proSettings = ref<Record<KnechtMode, boolean>>({
  referee: readSetting(PRO_KEYS.referee) === "on",
  player: readSetting(PRO_KEYS.player) === "on",
});
const proAvailable = computed(() => !twoPhone.value);
const proEnabled = computed(() => proSettings.value[mode.value]);
const proActive = computed(() => proEnabled.value && proAvailable.value);
const toggleProMode = () => {
  const current = mode.value;
  proSettings.value = {
    ...proSettings.value,
    [current]: !proSettings.value[current],
  };
  writeSetting(PRO_KEYS[current], proSettings.value[current] ? "on" : "off");
};
const vibrationSupported = isVibrationSupported();

// Nahansicht bleibt offen, solange getippt wird; ohne Eingabe schliesst sie von selbst
const EDGE_PROMPT_DURATION = 6000;
// flipped: Spielermodus, der Werfer steht am oberen Tischende - die Nahansicht zeigt zu ihm
const edgePrompt = ref<{
  index: number;
  edge: EdgeHit;
  standing: number[];
  flipped: boolean;
} | null>(null);
let edgeTimer: ReturnType<typeof setTimeout> | null = null;
const restartEdgeTimer = () => {
  if (edgeTimer) clearTimeout(edgeTimer);
  edgeTimer = setTimeout(() => {
    edgePrompt.value = null;
  }, EDGE_PROMPT_DURATION);
};
watch(
  () => game.actions.value.length,
  (length, previous) => {
    const last = game.actions.value[length - 1];
    // Halten bringt die Kontaktstellen schon mit: dann keine Nahansicht
    if (
      !proActive.value ||
      length <= (previous ?? 0) ||
      last?.type !== "throw" ||
      !last.edge ||
      last.edge.contacts?.length
    ) {
      // Naechster Wurf oder zurueckgenommen: die Nahansicht gehoert nicht mehr dazu
      if (length !== previous) edgePrompt.value = null;
      return;
    }
    // Becher, die zum Zeitpunkt des Wurfs noch standen (Ziel war das Rack des Gegners)
    const before = game.getStateAfter(length - 1);
    const hit = new Set(before.racks[getEnemy(before.activeTeamIndex)].hit);
    const flipped =
      !twoPhone.value &&
      mode.value === "player" &&
      before.activeTeamIndex === topTeam.value;
    edgePrompt.value = {
      index: length - 1,
      edge: last.edge,
      standing: Array.from({ length: 10 }, (_, cup) => cup).filter(
        (cup) => !hit.has(cup),
      ),
      flipped,
    };
    restartEdgeTimer();
  },
);
// Genaue Kante aus der Nahansicht in den gespeicherten Wurf uebernehmen
// Kante als reine Kopie in den Wurf (die Engine klont den Spielstand, reaktive Objekte darin liessen jeden weiteren Wurf scheitern)
const plainEdge = (edge: EdgeHit): EdgeHit => JSON.parse(JSON.stringify(edge));
const setEdge = (value: EdgeHit) => {
  const edge = plainEdge(value);
  const prompt = edgePrompt.value;
  const action = prompt ? game.actions.value[prompt.index] : undefined;
  if (!prompt || action?.type !== "throw" || action.outcome !== "miss") return;
  const actions = [...game.actions.value];
  actions[prompt.index] = { ...action, edge };
  game.replaceActions(actions);
  edgePrompt.value = { ...prompt, edge };
  restartEdgeTimer();
};

// Nach der Kante doch rein: der Fehlwurf wird zum Treffer auf diesen Becher (nur solange er der letzte Eintrag ist).
// Der Treffer laeuft wie ein normales Antippen (Animation, Bombe/Bouncer-Auswahl), die Kante kommt danach dazu.
const edgeCanHit = computed(() => {
  const prompt = edgePrompt.value;
  if (
    !prompt ||
    prompt.index !== game.actions.value.length - 1 ||
    prompt.edge.spinOut
  )
    return false;
  return getHittableCups(game.getStateAfter(prompt.index)).includes(
    prompt.edge.cup,
  );
});
let pendingHitEdge: { index: number; cup: number; edge: EdgeHit } | null = null;
const edgeIntoCup = async (cup: number) => {
  const prompt = edgePrompt.value;
  const action = prompt ? game.actions.value[prompt.index] : undefined;
  if (!prompt || !edgeCanHit.value || action?.type !== "throw") return;
  if (!getHittableCups(game.getStateAfter(prompt.index)).includes(cup)) return;
  const { spinOut: _spinOut, ...edge } = plainEdge(prompt.edge);
  edgePrompt.value = null;
  if (edgeTimer) clearTimeout(edgeTimer);
  game.undo(true);
  await nextTick();
  game.selectPlayer(action.player);
  pendingHitEdge = { index: prompt.index, cup, edge };
  game.tapCup(cup);
};
// Treffer eingetragen (sofort oder nach der Becherauswahl): Kante anhaengen
watch(
  () => game.actions.value.length,
  (length) => {
    const pending = pendingHitEdge;
    if (!pending) return;
    const last = game.actions.value[length - 1];
    if (
      length === pending.index + 1 &&
      last?.type === "throw" &&
      last.outcome === "hit" &&
      last.cup === pending.cup
    ) {
      const actions = [...game.actions.value];
      actions[pending.index] = { ...last, edge: pending.edge };
      game.replaceActions(actions);
    }
    pendingHitEdge = null;
  },
);
// Becherauswahl abgebrochen: keine Kante mehr anhaengen
watch(
  () => game.pick.value,
  (pick, before) => {
    if (
      before &&
      !pick &&
      game.actions.value.length <= (pendingHitEdge?.index ?? -1)
    )
      pendingHitEdge = null;
  },
);

// ─── Airball-Shots (nur Anzeige im Spiel, die Bestaetigung merkt sich nur dieses Handy) ───
const SHOT_EVERY_AIRBALLS = 3;
const shotStorageKey = () => `bipo_knecht_shots_${game.match.startedAt ?? 0}`;
const loadShots = (): number[] => {
  try {
    const stored: unknown = JSON.parse(readSetting(shotStorageKey()) ?? "");
    if (Array.isArray(stored)) return stored;
  } catch {
    /* noch keine bestaetigt */
  }
  return [0, 0];
};
const shotsConfirmed = ref(loadShots());
const airballs = computed(() =>
  ([0, 1] as const).map((teamIndex) =>
    countAirballs(state.value.turns, teamIndex),
  ),
);
const shotTeam = computed(() => {
  const due = ([0, 1] as const).find(
    (teamIndex) =>
      Math.floor(airballs.value[teamIndex]! / SHOT_EVERY_AIRBALLS) >
      (shotsConfirmed.value[teamIndex] ?? 0),
  );
  return due ?? null;
});
const confirmShot = (teamIndex: TeamIndex) => {
  shotsConfirmed.value = shotsConfirmed.value.map((count, index) =>
    index === teamIndex
      ? Math.floor(airballs.value[teamIndex]! / SHOT_EVERY_AIRBALLS)
      : count,
  );
  writeSetting(shotStorageKey(), JSON.stringify(shotsConfirmed.value));
};

// Jede Person des Teams bekommt einen Shot auf der Webseite: gleich getrunken oder offen ("Später")
const answerShot = async (teamIndex: TeamIndex, isDrunk: boolean) => {
  confirmShot(teamIndex);
  const [teamName, opponentName] = [
    getTeamName(game.match, teamIndex),
    getTeamName(game.match, getEnemy(teamIndex)),
  ];
  try {
    await unwrap(
      api.shots.post({
        shots: game.match.sides[teamIndex].players.map(({ name }) => ({
          name,
          teamName,
          opponentName,
        })),
        gameId: game.match.id,
        isDrunk,
      }),
    );
    if (!isDrunk)
      toast.add({
        severity: "info",
        summary: "Shot auf die Liste „Offene Shots“ gesetzt",
        life: 2500,
      });
  } catch {
    toast.add({
      severity: "error",
      summary: "Shot konnte nicht gespeichert werden",
      life: 3500,
    });
  }
};

// ─── Sicherheitsabfrage ───
type ConfirmDialog = {
  icon: KnechtIconName;
  title: string;
  text: string;
  confirmLabel: string;
  action: () => void;
};
const confirmDialog = ref<ConfirmDialog | null>(null);

// ─── Aktionen ───
// ─── Knecht Pro: Trickshot erst nach einem Nullwurf ───
// Der Ball ging auf den Tisch (Nullwurf eingetragen), dann wurde er gefangen: der Trickshot-Knopf ist frei, bis etwas
// anderes eingetragen wird. Antippen macht aus dem Nullwurf den Fang. Airball: der Ball ist weg, kein Fang.
// War es der letzte Ball des Zugs, ist schon das andere Team dran: Der Knopf "Gefangen?" blockiert es nicht.
const catchWindow = ref<{ index: number; team: TeamIndex } | null>(null);
watch(
  () => game.actions.value.length,
  (length, previous) => {
    catchWindow.value = null;
    const last = game.actions.value[length - 1];
    if (
      !proActive.value ||
      length <= (previous ?? 0) ||
      last?.type !== "throw" ||
      last.outcome !== "miss"
    )
      return;
    catchWindow.value = {
      index: length - 1,
      team: game.getStateAfter(length - 1).activeTeamIndex,
    };
  },
);
const roundEndPending = computed(() => {
  const window = catchWindow.value;
  return (
    !!window &&
    proActive.value &&
    game.state.value.status === "playing" &&
    game.state.value.activeTeamIndex !== window.team
  );
});
// Auf dem Tisch, auf den gerade geworfen wurde (wartet jetzt), im Spielermodus zum Team gedreht, das geworfen hat
const lateCatchPlace = computed(() => {
  const team = catchWindow.value?.team;
  if (mode.value === "referee" && !uprightField.value)
    return team === leftTeam.value
      ? "kn-late-catch--right"
      : "kn-late-catch--left";
  return team === topTeam.value
    ? [
        "kn-late-catch--bottom",
        { "kn-late-catch--flipped": !uprightField.value },
      ]
    : "kn-late-catch--top";
});
// Fang-Auswahl abgebrochen: der Nullwurf kommt zurueck
let missBeforeCatch: KnechtAction | null = null;
watch(sheet, (value, before) => {
  if (before !== "trickshot" || value === "trickshot" || !missBeforeCatch)
    return;
  const miss = missBeforeCatch;
  missBeforeCatch = null;
  game.replaceActions([...game.actions.value, miss]);
});

// Landestelle und Kante des gefangenen Nullwurfs bleiben am Trickshot
const touchedBy = (miss: KnechtAction | null) =>
  miss?.type !== "throw"
    ? undefined
    : {
        ...(miss.spot && { spot: miss.spot }),
        ...(miss.edge && { edge: miss.edge }),
        ...(miss.touches && { touches: miss.touches }),
      };

let trickshotAt: number | undefined; // Knopf gedrueckt: Zeitpunkt des Wurfs, auch wenn der Faenger erst danach gewaehlt wird
const openTrickshot = async (time?: number) => {
  trickshotAt = time;
  // Umschalter: ein noch nicht geworfener Trickshot wird beim erneuten Tippen zurueckgenommen
  if (game.trickshotPending.value) return game.undo();
  const window = catchWindow.value;
  const miss = window ? game.actions.value[window.index] : undefined;
  if (proActive.value && !game.pendingBall.value) {
    if (
      !window ||
      window.index !== game.actions.value.length - 1 ||
      miss?.type !== "throw"
    )
      return;
    // Nullwurf zuruecknehmen, der Ball ist gefangen: gleicher Werfer, dann wie bisher
    edgePrompt.value = null;
    game.undo(true);
    await nextTick();
    game.selectPlayer(miss.player);
    // Ohne Ton: der Nullwurf hatte schon seinen
    if (activeTeam.value.players.length === 1)
      return game.trickshot(0, true, undefined, touchedBy(miss));
    missBeforeCatch = miss;
    sheet.value = "trickshot";
    return;
  }
  // Im 1 gegen 1 faengt nur einer: kein Auswahl-Sheet
  if (activeTeam.value.players.length === 1) game.trickshot(0, false, time);
  else sheet.value = "trickshot";
};

const catchTrickshot = (catcher: number) => {
  const miss = missBeforeCatch;
  missBeforeCatch = null;
  game.trickshot(catcher, !!miss, trickshotAt, touchedBy(miss));
  sheet.value = null;
};

// Zeitpunkt des Deathcups: Sonderaktionen geoeffnet, nicht die Bestaetigung danach
let specialOpenedAt = 0;
watch(sheet, (value) => {
  if (value === "special") specialOpenedAt = Date.now();
});
const confirmDeathcup = () => {
  sheet.value = null;
  confirmDialog.value = {
    icon: "deathcup",
    title: "Deathcup?",
    text: `Hat ${throwerName.value} wirklich in einen getroffenen, noch nicht ausgetrunkenen Becher getroffen? Das Spiel endet sofort.`,
    confirmLabel: "Ja, Deathcup",
    action: () => game.deathcup(specialOpenedAt),
  };
};

const confirmAbort = () => {
  sheet.value = null;
  confirmDialog.value = {
    icon: "miss",
    title: "Spiel wirklich beenden?",
    text: multiDevice.value
      ? "Das Spiel wird auf allen Handys abgebrochen und nicht gespeichert."
      : "Das Spiel wird abgebrochen und nicht gespeichert.",
    confirmLabel: "Ja, abbrechen",
    action: () => emit("exit"),
  };
};

const startGame = (teamIndex: TeamIndex) => {
  game.start(teamIndex);
  game.match.startedAt = nextActionTime().time;
  enterFullscreen();
  requestWakeLock();
};

// ─── Start aus der Anstoss-Lobby: kein "Wer faengt an?", nur Schnick-Schnack-Schnuck als Popup ueber dem Feld ───
// Jedes Handy rechnet dasselbe Ergebnis aus (Startwert = Live-Spiel). Wer zuerst fertig ist, startet; die anderen
// bekommen den Start auch ueber den Abgleich. Die Spielzeit laeuft ab der Entscheidung.
const lobbyStart = computed(() => !!props.isFromLobby && !!props.live.binding);
const rpsVisible = ref(lobbyStart.value && !game.isStarted.value);
const onRpsDecided = (teamIndex: TeamIndex) => {
  if (!game.isStarted.value) startGame(teamIndex);
};
const onRpsDone = () => {
  rpsVisible.value = false;
};

// ─── Zweites Handy / Live: aktueller Stand und Stand vom anderen Handy uebernehmen ───
const getState = (): LiveState => ({
  startSide: game.startTeamIndex.value,
  startedAt:
    game.startTeamIndex.value !== null && game.match.startedAt
      ? new Date(game.match.startedAt)
      : null,
  // Becherfarben koennen sich nach dem Anlegen noch aendern (Startdialog, Menue)
  cupColors: [...game.match.cupColors],
  actions: game.actions.value,
  isPaused: paused.value,
  pausedBy: paused.value ? pausedBy.value : null,
  readyDeviceIds: paused.value ? pauseReady.value : [],
});

const applyRemote = (remote: LiveState): boolean => {
  // Pause gilt fuer alle Handys (sonst wuerde das andere Handy sie beim naechsten Abgleich wieder aufheben)
  paused.value = remote.isPaused;
  pausedBy.value = remote.pausedBy;
  pauseReady.value = remote.isPaused ? [...remote.readyDeviceIds] : [];
  if (toStableJson(remote.cupColors) !== toStableJson(game.match.cupColors))
    game.match.cupColors = [...remote.cupColors];
  if (remote.startSide !== null && game.startTeamIndex.value === null) {
    if (remote.startedAt) game.match.startedAt = remote.startedAt.getTime();
    game.startTeamIndex.value = remote.startSide;
    requestWakeLock();
  }
  if (toStableJson(remote.actions) === toStableJson(game.actions.value))
    return true;
  // syncActions: neue Wuerfe des anderen Handys zeigen ihre Animation auch hier
  return !game.syncActions(remote.actions.map((action) => ({ ...action })));
};

defineExpose({ getState, applyRemote });

// ─── "Wohin danach?": Countdown steht, solange ein Finger liegt, etwas ueber dem Feld offen ist oder das Handy gesperrt ist ───
const fingers = new Set<number>();
const updateFingers = () => game.holdPending("finger", fingers.size > 0);
const onAnyPointerDown = (event: PointerEvent) => {
  // Neuer erster Finger: ein frueherer ist sicher weg, auch wenn sein Loslassen nie gemeldet wurde
  if (event.isPrimary) fingers.clear();
  fingers.add(event.pointerId);
  updateFingers();
};
const onAnyPointerEnd = (event: PointerEvent) => {
  fingers.delete(event.pointerId);
  updateFingers();
};
const onVisibilityChange = () => {
  if (document.hidden) {
    fingers.clear();
    updateFingers();
  }
  game.holdPending("hidden", document.hidden);
};
watch(
  () =>
    paused.value ||
    !!sheet.value ||
    !!confirmDialog.value ||
    !!edgePrompt.value ||
    (shotTeam.value !== null && showsShot(shotTeam.value)),
  (covered) => game.holdPending("overlay", covered),
  { immediate: true, flush: "sync" },
);

// ─── Fortschritt melden (wird im localStorage gesichert) ───
// Zugzeit: Pausen zaehlen nicht (gilt auch, wenn ein anderes Handy pausiert)
watch(paused, (value) => game.setPaused(value), {
  immediate: true,
  flush: "sync",
});

watch(
  [
    game.actions,
    game.startTeamIndex,
    hasReferee,
    paused,
    pauseReady,
    game.clock,
  ],
  () => {
    emitChange();
  },
);

watch(game.isOver, (isOver) => {
  sheet.value = null;
  paused.value = false;
  if (isOver) {
    writeSetting(shotStorageKey(), null);
    releaseWakeLock();
    exitFullscreen();
    unlockOrientation();
  } else if (game.isStarted.value) {
    requestWakeLock();
  }
});

onMounted(() => {
  orientationQuery.addEventListener("change", onOrientationChange);
  screen.orientation?.addEventListener("change", onScreenTurn);
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("pointerdown", onAnyPointerDown, true);
  window.addEventListener("pointerup", onAnyPointerEnd, true);
  window.addEventListener("pointercancel", onAnyPointerEnd, true);
  if (game.isStarted.value && !game.isOver.value) requestWakeLock();
  if (game.droppedActions)
    toast.add({
      severity: "warn",
      summary: `${game.droppedActions} Einträge passten nicht mehr zu den aktuellen Regeln und wurden entfernt`,
      life: 6000,
    });
});

onUnmounted(() => {
  orientationQuery.removeEventListener("change", onOrientationChange);
  screen.orientation?.removeEventListener("change", onScreenTurn);
  document.removeEventListener("fullscreenchange", onFullscreenChange);
  document.removeEventListener("visibilitychange", onVisibilityChange);
  window.removeEventListener("pointerdown", onAnyPointerDown, true);
  window.removeEventListener("pointerup", onAnyPointerEnd, true);
  window.removeEventListener("pointercancel", onAnyPointerEnd, true);
  releaseWakeLock();
  unlockOrientation();
  exitFullscreen();
});
</script>

<style scoped>
.KnechtTable {
  position: fixed;
  inset: 0;
  z-index: 1000;
  overflow: hidden;
  background: var(--page-gray);
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.kn-board {
  position: absolute;
  inset: 0;
  display: flex;
}

/* Schiedsrichter im Hochformat: Feld um 90 Grad gedreht */
.kn-field {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
}
.kn-field--player {
  flex-direction: column;
}
.kn-field--referee {
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  transition: grid-template-columns 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}
/* Becher und Spieler beider Tische liegen im selben Raster: die Spielerleiste ist links und rechts gleich hoch */
.kn-field--referee .kn-end {
  display: contents;
}
.kn-field--referee .kn-end > * {
  grid-column: 1;
  min-width: 0;
}
.kn-field--referee .kn-end + .kn-end > * {
  grid-column: 2;
  border-left: 2px solid var(--bp-surface);
}
.kn-field--referee .kn-end > * {
  grid-row: 1;
}
.kn-field--referee .kn-end-rack {
  position: relative;
}
.kn-end-controls {
  position: absolute;
  top: 50%;
  z-index: 2;
  width: min(150px, calc(100% - 16px));
  transform: translateY(-50%);
}
/* Am Rand zum Ziel-Tisch, untereinander (ausgegraute Becher duerfen verdeckt sein) */
.kn-end-controls--left {
  left: 8px;
}
.kn-end-controls--right {
  right: 8px;
}
.kn-end-controls :deep(.KnechtControls) {
  width: 100%;
}
/* Laengere Texte (z.B. "Bouncer: wo kam er auf?") brechen im Knopf um, statt herauszulaufen */
.kn-end-controls :deep(.kn-control) {
  height: auto;
  min-height: 40px;
  padding: 4px 8px;
  font-size: 13px;
  line-height: 1.15;
}
/* Gesperrt: nicht durchsichtig, sonst scheinen die Becher darunter durch */
.kn-end-controls :deep(.kn-control:disabled) {
  opacity: 1;
  color: var(--bp-text-subtle);
  box-shadow: none;
}
/* Namensleiste oben ueber dem Tisch (beim werfenden Team ueber dem ausgegrauten Dreieck) */
.kn-field--referee .KnechtPlayers {
  position: relative;
  z-index: 2;
  align-self: start;
  background: color-mix(in srgb, var(--bp-surface) 82%, transparent);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  box-shadow: 0 1px 0 rgba(31, 35, 40, 0.08);
}
/* Zwei Handys, das andere Team ist dran: Stand bleibt lesbar, Eingabe gesperrt */
.kn-field--player {
  position: relative;
}
.kn-wait {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(128, 128, 128, 0.18);
  backdrop-filter: grayscale(0.85);
}
.kn-wait-pill {
  max-width: calc(100% - 136px);
  padding: 8px 14px;
  border-radius: 999px;
  background: var(--bp-text-strong);
  color: var(--bp-surface);
  font-size: 13px;
  font-weight: 700;
  text-align: center;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.2);
}

.kn-end {
  display: flex;
  flex: 3 1 0;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  transition: flex-grow 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}
.kn-end--target {
  flex-grow: 7;
}
.kn-end-rack {
  flex: 1;
  min-height: 0;
}
.kn-field--player .kn-end + .kn-end {
  border-top: 2px solid var(--bp-surface);
}

/* ─── Overlays ─── */
.kn-overlay {
  position: absolute;
  inset: 0;
  z-index: 25;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(31, 35, 40, 0.45);
}
.kn-pause-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(360px, 100%);
  padding: 20px;
  border-radius: 20px;
  background: var(--bp-surface);
  text-align: center;
}
.kn-pause-title {
  font-size: 26px;
  font-weight: 800;
  color: var(--bp-text-strong);
}
.kn-pause-tap {
  cursor: pointer;
}
.kn-pause-hint {
  font-size: 13px;
  font-weight: 700;
  color: var(--bp-text-muted);
  animation: kn-pause-blink 1.6s ease-in-out infinite;
}
@keyframes kn-pause-blink {
  50% {
    opacity: 0.45;
  }
}
.kn-pause-by {
  margin-top: -4px;
  font-size: 14px;
  font-weight: 700;
  opacity: 0.75;
}
.kn-pause-score {
  font-size: 14px;
  font-weight: 600;
  color: var(--bp-text-muted);
}

/* ─── Ball ─── */
.kn-ball {
  /* Groesse im echten Verhaeltnis zum Becher (siehe KnechtRack.vue) */
  --kn-ball-size: 18px;
  position: absolute;
  z-index: 24;
  width: var(--kn-ball-size);
  height: var(--kn-ball-size);
  margin: calc(var(--kn-ball-size) / -2) 0 0 calc(var(--kn-ball-size) / -2);
  border-radius: 50%;
  background: var(--bp-surface);
  box-shadow:
    0 0 0 1px rgba(31, 35, 40, 0.12),
    0 3px 6px rgba(31, 35, 40, 0.25);
  pointer-events: none;
  animation: kn-ball-drop 1.5s ease-out forwards;
}
.kn-ball--airball {
  animation-name: kn-ball-fly;
}
.kn-ball--hit {
  background: transparent;
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.9);
  animation-name: kn-ball-splash;
  animation-duration: 0.7s;
}
/* Nullwurf: Ball faellt auf den Tisch, springt nach und bleibt kurz liegen */
@keyframes kn-ball-drop {
  0% {
    transform: scale(1.9);
    opacity: 0;
  }
  20% {
    transform: scale(1);
    opacity: 1;
  }
  32% {
    transform: scale(1.18);
  }
  44% {
    transform: scale(1);
  }
  52% {
    transform: scale(1.06);
  }
  60% {
    transform: scale(1);
  }
  80% {
    opacity: 1;
  }
  100% {
    transform: scale(1);
    opacity: 0;
  }
}
/* Airball: Ball fliegt heran, wird kleiner und verschwindet hinter dem Tisch */
@keyframes kn-ball-fly {
  0% {
    transform: scale(2.2);
    opacity: 0;
  }
  15% {
    opacity: 1;
  }
  55% {
    transform: scale(0.9);
    opacity: 1;
  }
  100% {
    transform: scale(0.55);
    opacity: 0;
  }
}
/* Treffer: kurzer Spritzer im Becher */
@keyframes kn-ball-splash {
  0% {
    transform: scale(0.4);
    opacity: 1;
  }
  100% {
    transform: scale(2.6);
    opacity: 0;
  }
}

/* ─── Sicherheitsabfrage ─── */
.kn-confirm {
  z-index: 30;
}
.kn-confirm-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: min(340px, 100%);
  padding: 22px 18px 18px;
  border-radius: 20px;
  background: var(--bp-surface);
  text-align: center;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.25);
}
.kn-confirm-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--bp-primary-faint);
  color: var(--main-color);
  font-size: 30px;
}
.kn-confirm-title {
  font-size: 20px;
  font-weight: 800;
  color: var(--bp-text-strong);
}
.kn-confirm-text {
  font-size: 14px;
  color: var(--bp-text-muted);
}
.kn-confirm-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  width: 100%;
  margin-top: 8px;
}
.kn-confirm-actions .kn-menu-sublabel {
  margin-bottom: -4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--bp-text-muted);
}
.kn-menu-button {
  justify-content: center;
}
/* ─── Knecht Pro: letzter Ball des Zugs gefangen? Liegt auf dem wartenden Tisch ─── */
.kn-late-catch {
  position: absolute;
  left: 50%;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 16px;
  border: none;
  border-radius: 999px;
  background: var(--bp-text-strong);
  color: var(--bp-surface);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transform: translate(-50%, -50%);
}
.kn-late-catch--top {
  top: 22%;
}
.kn-late-catch--bottom {
  top: 78%;
}
.kn-late-catch--flipped {
  transform: translate(-50%, -50%) rotate(180deg);
}
.kn-late-catch--left {
  left: 20%;
  top: 80%;
}
.kn-late-catch--right {
  left: 80%;
  top: 80%;
}
/* Mehrere Handys: Mitspieler wirft noch, der eigene Name bleibt ueber der Sperre antippbar */
.kn-players--ready {
  position: relative;
  z-index: 21;
}
/* Schwebendes Menue (Rueckgaengig, Menue) */
.KnechtSideBar {
  z-index: 25;
}
/* Schiri quer (hochkant laegen die Knoepfe auf den Spielerkarten): Rueckgaengig, Menue und Verlauf unten mittig am Rand, nebeneinander. Dort liegt immer der Ziel-Tisch
   neben seinem Hinweis, nicht ueber Bechern, Namen oder den Knoepfen des werfenden Teams. */
.kn--referee:not(.kn--upright) .KnechtSideBar {
  top: auto;
  right: auto;
  bottom: 8px;
  left: 50%;
  transform: translateX(-50%);
}
.kn--referee:not(.kn--upright) .KnechtSideBar :deep(.kn-fab-menu) {
  flex-direction: row;
  gap: 8px;
}

/* ─── Knecht Pro: Nahansicht der Kante ─── */
.kn-edge-overlay {
  position: absolute;
  inset: 0;
  z-index: 26;
  display: flex;
  align-items: center;
  justify-content: center;
  /* Blockiert den naechsten Wurf nicht: nur die Karte selbst nimmt Tipps an */
  pointer-events: none;
}
.kn-edge-overlay > * {
  pointer-events: auto;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.3);
}
.kn-edge-enter-active,
.kn-edge-leave-active {
  transition: opacity 0.2s ease;
}
.kn-edge-enter-from,
.kn-edge-leave-to {
  opacity: 0;
}
/* Mehrere Handys: selbst dran. Sitzt im eigenen Tischende (dort wird gerade nicht getippt) */
.kn-end--own {
  position: relative;
}
.kn-myturn {
  position: absolute;
  left: 50%;
  top: 10px;
  z-index: 6;
  transform: translateX(-50%);
  padding: 7px 14px;
  border-radius: 999px;
  background: var(--main-color);
  color: white;
  font-size: 14px;
  font-weight: 800;
  white-space: nowrap;
  pointer-events: none;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.2);
}
.kn-myturn-enter-active,
.kn-myturn-leave-active {
  transition: opacity 0.25s ease;
}
.kn-myturn-enter-from,
.kn-myturn-leave-to {
  opacity: 0;
}

/* Mehrere Handys: wer trinkt */
.kn-drink {
  position: absolute;
  left: 50%;
  bottom: 22%;
  z-index: 21; /* ueber der grauen Sperre (kn-wait) */
  transform: translateX(-50%);
  padding: 9px 16px;
  border-radius: 999px;
  background: #f5b82e;
  color: #1f2328;
  font-size: 15px;
  font-weight: 800;
  white-space: nowrap;
  pointer-events: none;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.22);
}
.kn-drink--me {
  font-size: 18px;
  animation: kn-drink-pulse 0.6s ease-in-out 3;
}
@keyframes kn-drink-pulse {
  50% {
    transform: translateX(-50%) scale(1.08);
  }
}
.kn-drink-enter-active,
.kn-drink-leave-active {
  transition:
    opacity 0.25s ease,
    translate 0.25s ease;
}
.kn-drink-enter-from,
.kn-drink-leave-to {
  opacity: 0;
  translate: 0 12px;
}

/* Live-Hinweis auf dem Startbildschirm und im Menue */
.kn-live-chip {
  position: absolute;
  top: 12px;
  left: 50%;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border: 1px solid var(--bp-border);
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
  transform: translateX(-50%);
  cursor: pointer;
}
.kn-live-dot {
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #e5484d;
  animation: kn-live-pulse 1.6s infinite;
}
.kn-live-dot--off {
  background: var(--bp-text-faint);
  animation: none;
}
@keyframes kn-live-pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(229, 72, 77, 0.6);
  }
  70% {
    box-shadow: 0 0 0 7px rgba(229, 72, 77, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(229, 72, 77, 0);
  }
}
.kn-shot {
  z-index: 28;
}
.kn-shot-icon {
  background: #fff1d6;
  font-size: 30px;
}
.kn-shot-actions {
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 8px;
  width: 100%;
  margin-top: 8px;
}
.kn-shot-button {
  justify-content: center;
}
.kn-shot-hint {
  font-size: 11px;
  color: var(--bp-text-muted);
}
.kn-confirm-enter-active,
.kn-confirm-leave-active {
  transition: opacity 0.2s ease;
}
.kn-confirm-enter-active .kn-confirm-card {
  animation: kn-pop 0.32s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.kn-confirm-leave-active .kn-confirm-card {
  transition: scale 0.2s ease;
  scale: 0.92;
}
.kn-confirm-enter-from,
.kn-confirm-leave-to {
  opacity: 0;
}
.kn-confirm-enter-active .kn-confirm-icon {
  animation: kn-shake 0.5s ease 0.15s;
}
@keyframes kn-pop {
  from {
    scale: 0.7;
    opacity: 0;
  }
  to {
    scale: 1;
    opacity: 1;
  }
}
@keyframes kn-shake {
  0%,
  100% {
    rotate: 0deg;
  }
  25% {
    rotate: -12deg;
  }
  50% {
    rotate: 10deg;
  }
  75% {
    rotate: -6deg;
  }
}

/* ─── Menue ─── */
.kn-menu-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.kn-menu-hint {
  margin-top: -2px;
  font-size: 11px;
  color: var(--bp-text-muted);
  text-align: center;
}
.kn-menu-label {
  margin-top: 6px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--bp-text-secondary);
}
.kn-menu-button {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 0 14px;
  border: 1px solid var(--bp-border);
  border-radius: 12px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.kn-menu-button:active {
  background: var(--page-gray);
}
/* Sonderaktion: grosse Knoepfe mit kurzer Erklaerung darunter */
.kn-special-button {
  min-height: 60px;
  padding: 10px 14px;
}
.kn-special-button > span {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.kn-special-button small {
  font-size: 12px;
  font-weight: 500;
  color: var(--bp-text-muted);
}
.kn-menu-button--primary {
  justify-content: center;
  border: none;
  background: var(--main-color);
  color: white;
  font-weight: 700;
}
.kn-menu-button--danger {
  border-color: var(--bp-primary-weak);
  background: var(--bp-primary-faint);
  color: var(--main-color);
}
/* An/Aus-Einstellung: gleiche Zeile wie ein Knopf, rechts ein Schalter mit sichtbarem Zustand */
.kn-menu-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 6px 14px;
  border: 1px solid var(--bp-border);
  border-radius: 12px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.kn-menu-toggle-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.kn-menu-toggle-text small {
  font-size: 12px;
  font-weight: 500;
  color: var(--bp-text-muted);
}
.kn-menu-switch {
  position: relative;
  flex-shrink: 0;
  width: 44px;
  height: 26px;
  border-radius: 999px;
  background: var(--bp-fill-strong);
  transition: background 0.2s ease;
}
.kn-menu-switch::after {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: white;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  transition: transform 0.2s ease;
}
.kn-menu-toggle[aria-checked="true"] .kn-menu-switch {
  background: var(--main-color);
}
.kn-menu-toggle[aria-checked="true"] .kn-menu-switch::after {
  transform: translateX(18px);
}
</style>
