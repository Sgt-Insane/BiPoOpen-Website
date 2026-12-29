-- "Spiel ist live" und "Livestream" sind jetzt von Anfang an eingeschaltet. Bisher angemeldete Geraete haben noch die
-- alte Voreinstellung "off" gespeichert: Sie bekommen dieselbe Auswahl wie bei den Ergebnissen. Wer alle Spiele
-- ausgeschaltet hat, bekommt weiterhin nichts.
UPDATE "push_subscriptions"
SET "preferences" = "preferences" || CASE
    WHEN 'followed' IN ("preferences"->>'openGames', "preferences"->>'leagueGames', "preferences"->>'tournamentResults')
      THEN '{"liveGames": "followed", "livestreams": "followed"}'::jsonb
    ELSE '{"liveGames": "all", "livestreams": "all"}'::jsonb
  END
WHERE "preferences"->>'liveGames' = 'off'
  AND "preferences"->>'livestreams' = 'off'
  AND NOT (
    "preferences"->>'openGames' = 'off'
    AND "preferences"->>'leagueGames' = 'off'
    AND "preferences"->>'tournamentResults' = 'off'
  );
