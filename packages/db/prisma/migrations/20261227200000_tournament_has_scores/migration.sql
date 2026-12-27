-- Beim BiPo Open 2020 ist nur der Sieger erfasst. Bisher stand das im Code der alten Webseite
UPDATE "competitions"
SET "settings" = "settings" || jsonb_build_object('hasScores', "slug" <> 'weck-bipo-open-2020')
WHERE "type" = 'tournament';
