import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import OpenGame from "../models/OpenGame";
import { cardTeam, describeResult, gamePlayerNames, notify, playerProfilePath, pushEndpointOf, resultImageUrl } from "../util/notify";
import { cleanLocation, withCleanLocation } from "../util/gameLocation";
import { cleanGameId, isDuplicateKey, keepGameId } from "../util/gameId";
import { cleanTurns, withCleanTurns } from "../util/ballDetails";
import { cleanKnechtRules, keepKnechtRules } from "../util/knechtRules";
import { hasValidScores } from "../util/gameScores";

// Dieselbe Spiel-ID nochmal (z.B. Antwort ging verloren, erneut "Speichern"): kein zweites Spiel und kein zweiter Push.
// Der neue Stand gilt, falls dazwischen im Knecht noch ein Wurf korrigiert wurde.
const saveAgain = async (gameId: string, game: InstanceType<typeof OpenGame>) => {
    const existing = await OpenGame.findOne({ gameId });
    if (!existing) return null;
    // overwrite statt set: was im neuen Stand fehlt (z.B. ein zurueckgenommener Re-Rack), darf nicht stehen bleiben
    return existing.overwrite({ ...game.toObject(), _id: existing._id }).save();
};

const createOpenGame = async (req: Request, res: Response, next: NextFunction) => {
    const { team1, team2, time, turns, endTime, referee, events, cupColors, location } = req.body;
    const gameId = cleanGameId(req.body.gameId);

    if (!hasValidScores(req.body)) return res.status(400).json({ message: 'Invalid score' });

    const openGame = new OpenGame({
        _id: new mongoose.Types.ObjectId(),
        team1,
        team2,
        time,
        endTime,
        referee,
        events,
        cupColors,
        location: cleanLocation(location),
        gameId,
        knechtRules: cleanKnechtRules(req.body.knechtRules),
        turns: cleanTurns(turns) || [] // Falls noch keine Runden vorhanden sind
    });

    try {
        const saved = gameId && await saveAgain(gameId, openGame);
        if (saved) return res.status(201).json({ openGame: saved });
    } catch (error) {
        return res.status(500).json({ error });
    }

    openGame
        .save()
        .then(async (openGame) => {
            // await, damit Vercel die Funktion nicht vor dem Versand einfriert
            const result = describeResult(openGame.team1, openGame.team2);
            // ?push=0: kein Push, z.B. wenn ein bestehendes Spiel nur in eine andere Spielart uebertragen wird
            if (req.query.push !== '0') await notify('openGames', {
                title: `🍺 ${result.title}`,
                body: result.isDraw ? 'Unentschieden · Offenes Spiel' : `gegen ${result.opponents} · Offenes Spiel`,
                url: '/',
                image: resultImageUrl(cardTeam(openGame.team1), cardTeam(openGame.team2), 'Offenes Spiel'),
                tag: `openGame-${openGame._id}`,
                actions: [
                    { action: 'game', title: 'Spiel ansehen', url: '/' },
                    { action: 'profile', title: `Profil von ${result.winnerName.split(' ')[0]}`, url: playerProfilePath(result.winnerName) }
                ]
            }, gamePlayerNames(openGame.team1, openGame.team2), pushEndpointOf(req));

            res.status(201).json({ openGame });
        })
        .catch(async (error) => {
            // Zwei Anfragen gleichzeitig: die andere war schneller (Unique-Index)
            const saved = gameId && isDuplicateKey(error) ? await saveAgain(gameId, openGame).catch(() => null) : null;
            saved ? res.status(201).json({ openGame: saved }) : res.status(500).json({ error });
        });
};

const readOpenGame = (req: Request, res: Response, next: NextFunction) => {
    const openGameID = req.params.openGameID;

    OpenGame.findOne({ _id: openGameID })
        .then((openGame) => {
            if (openGame) {
                res.status(200).json({ openGame });
            } else {
                res.status(404).json({ message: "Open Game not found" });
            }
        })
        .catch((error) => {
            res.status(500).json({ error });
        });
};

const readAll = (req: Request, res: Response, next: NextFunction) => {
    // lean: reine Objekte statt Mongoose-Dokumente, deutlich schneller bei vielen Spielen
    OpenGame.find()
        .lean()
        .then((openGames) => {
            res.status(200).json({ openGames });
        })
        .catch((error) => {
            res.status(500).json({ error });
        });
};

const updateOpenGame = (req: Request, res: Response, next: NextFunction) => {
    const openGameId = req.params.openGameId;
    

    OpenGame.findById(openGameId)
        .then((openGame) => {
            if (openGame) {
                const stored = openGame.toObject();
                openGame.set(withCleanTurns(withCleanLocation(keepKnechtRules(keepGameId(req.body, openGame.gameId), openGame.knechtRules))));
                // Auch das fertige Dokument pruefen: die Anfrage kann einzelne Felder als Pfad enthalten (team1.players.0.score)
                if (!hasValidScores(req.body, stored) || !hasValidScores(openGame, stored)) return res.status(400).json({ message: 'Invalid score' });

                openGame
                    .save({ validateBeforeSave: false})
                    .then((openGame) => res.status(201).json({ openGame }))
                    .catch((error) => { console.log(error); res.status(500).json({ error }) });
            } else {
                res.status(404).json({ message: 'not found' });
            }
        })
        .catch((error) => res.status(500).json({ error }));
};

const deleteOpenGame = (req: Request, res: Response, next: NextFunction) => {
    const openGameId = req.params.openGameId;

    OpenGame.findByIdAndDelete(openGameId)
        .then((openGame) => {
            if (openGame) return res.status(200).json({ message: "Open Game deleted" });
            
            return res.status(404).json({ message: "Open Game not found" });
        })
        .catch((error) => {
            return res.status(500).json({ error });
        });
};

export default { createOpenGame, readOpenGame, readAll, updateOpenGame, deleteOpenGame };