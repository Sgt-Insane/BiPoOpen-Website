import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import LeagueGame from "../models/LeagueGame";
import { cardTeam, describeResult, gamePlayerNames, notify, pushEndpointOf, resultImageUrl } from "../util/notify";
import { cleanLocation, withCleanLocation } from "../util/gameLocation";
import { hasValidScores } from "../util/gameScores";

const createLeagueGame = (req: Request, res: Response, next: NextFunction) => {
    const { team1, team2, time, turns, endTime, season, league, cupId, cupRound, referee, events, cupColors, location } = req.body;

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
        turns: turns || [] // Falls noch keine Runden vorhanden sind
    });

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
        .catch((error) => res.status(500).json({ error }));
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
                leagueGame.set(withCleanLocation(req.body));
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