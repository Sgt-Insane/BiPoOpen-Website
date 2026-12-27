import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import LeagueGame from "../models/LeagueGame";
import { cardTeam, describeResult, gamePlayerNames, notify, pushEndpointOf, resultImageUrl } from "../util/notify";
import { cleanLocation, withCleanLocation } from "../util/gameLocation";
import { cleanGameId, isDuplicateKey, keepGameId } from "../util/gameId";
import { cleanTurns, withCleanTurns } from "../util/ballDetails";
import { cleanKnechtRules, keepKnechtRules } from "../util/knechtRules";
import { hasValidScores } from "../util/gameScores";

// Dieselbe Spiel-ID nochmal (z.B. Antwort ging verloren, erneut "Speichern"): kein zweites Spiel und kein zweiter Push.
// Der neue Stand gilt, falls dazwischen im Knecht noch ein Wurf korrigiert wurde.
const saveAgain = async (gameId: string, game: InstanceType<typeof LeagueGame>) => {
    const existing = await LeagueGame.findOne({ gameId });
    if (!existing) return null;
    // overwrite statt set: was im neuen Stand fehlt (z.B. ein zurueckgenommener Re-Rack), darf nicht stehen bleiben
    return existing.overwrite({ ...game.toObject(), _id: existing._id }).save();
};

const createLeagueGame = async (req: Request, res: Response, next: NextFunction) => {
    const { team1, team2, time, turns, endTime, season, league, cupId, cupRound, referee, events, cupColors, location } = req.body;
    const gameId = cleanGameId(req.body.gameId);

    if (!hasValidScores(req.body)) return res.status(400).json({ message: 'Invalid score' });

    const leagueGame = new LeagueGame({
        _id: new mongoose.Types.ObjectId(),
        team1,
        team2,
        time,
        endTime,
        season,
        league,
        cupId,
        cupRound,
        referee,
        events,
        cupColors,
        location: cleanLocation(location),
        gameId,
        knechtRules: cleanKnechtRules(req.body.knechtRules),
        turns: cleanTurns(turns) || [] // Falls noch keine Runden vorhanden sind
    });

    try {
        const saved = gameId && await saveAgain(gameId, leagueGame);
        if (saved) return res.status(201).json({ leagueGame: saved });
    } catch (error) {
        return res.status(500).json({ error });
    }

    leagueGame
        .save()
        .then(async (leagueGame) => {
            const result = describeResult(leagueGame.team1, leagueGame.team2, true);
            const seasonPath = leagueGame.season ? `/League/${leagueGame.season}` : '/League';
            const url = leagueGame.cupId ? `${seasonPath}/Pokal` : `${seasonPath}/${leagueGame.league ?? 1}`;
            // ?push=0: kein Push, z.B. wenn ein bestehendes Spiel nur in eine andere Spielart uebertragen wird
            if (req.query.push !== '0') await notify('leagueGames', {
                title: `🏆 ${result.title}`,
                body: leagueGame.cupId ? 'BiPo League Cup' : `${leagueGame.league ?? 1}. Liga · BiPo League`,
                url,
                image: resultImageUrl(cardTeam(leagueGame.team1, true), cardTeam(leagueGame.team2, true), leagueGame.cupId ? 'BiPo League Cup' : `${leagueGame.league ?? 1}. Liga`, true),
                tag: `leagueGame-${leagueGame._id}`,
                actions: [{ action: 'table', title: leagueGame.cupId ? 'Pokal ansehen' : 'Tabelle', url }]
            }, gamePlayerNames(leagueGame.team1, leagueGame.team2), pushEndpointOf(req));

            res.status(201).json({ leagueGame });
        })
        .catch(async (error) => {
            // Zwei Anfragen gleichzeitig: die andere war schneller (Unique-Index)
            const saved = gameId && isDuplicateKey(error) ? await saveAgain(gameId, leagueGame).catch(() => null) : null;
            saved ? res.status(201).json({ leagueGame: saved }) : res.status(500).json({ error });
        });
};

const readAll = (req: Request, res: Response, next: NextFunction) => {
    // lean: reine Objekte statt Mongoose-Dokumente, deutlich schneller bei vielen Spielen
    LeagueGame.find()
        .lean()
        .then((leagueGames) => {
            res.status(200).json({ leagueGames });
        })
        .catch((error) => {
            res.status(500).json({ error });
        });
};

const updateLeagueGame = (req: Request, res: Response, next: NextFunction) => {
    const leagueGameId = req.params.leagueGameId;
    
    LeagueGame.findById(leagueGameId)
        .then((leagueGame) => {
            if (leagueGame) {
                const stored = leagueGame.toObject();
                leagueGame.set(withCleanTurns(withCleanLocation(keepKnechtRules(keepGameId(req.body, leagueGame.gameId), leagueGame.knechtRules))));
                // Auch das fertige Dokument pruefen: die Anfrage kann einzelne Felder als Pfad enthalten (team1.players.0.score)
                if (!hasValidScores(req.body, stored) || !hasValidScores(leagueGame, stored)) return res.status(400).json({ message: 'Invalid score' });

                leagueGame
                    .save()
                    .then((leagueGame) => res.status(201).json({ leagueGame }))
                    .catch((error) => res.status(500).json({ error }));
            } else {
                res.status(404).json({ message: 'not found' });
            }
        })
        .catch((error) => res.status(500).json({ error }));
};

const deleteLeagueGame = (req: Request, res: Response, next: NextFunction) => {
    const leagueGameId = req.params.leagueGameId;

    LeagueGame.findByIdAndDelete(leagueGameId)
        .then((leagueGame) => {
            if (leagueGame) return res.status(200).json({ message: "League Game deleted" });
            
            return res.status(404).json({ message: "League Game not found" });
        })
        .catch((error) => {
            return res.status(500).json({ error });
        });
};

export default { createLeagueGame, readAll, updateLeagueGame, deleteLeagueGame };