import { Request, Response } from "express";
import crypto from "crypto";
import LiveGame from "../models/LiveGame";
import LiveViewer from "../models/LiveViewer";
import { pushLive } from "../util/livePush";
import { pushEndpointOf } from "../util/notify";

// Livestream zu einem Live-Spiel: bringt das Kamera-Handy und die Zuschauer zusammen (WebRTC-Signalisierung).
// Das Video selbst laeuft nie ueber den Server.
//
// Ablauf: Kamera startet (bewusst ohne PIN, jeder darf ein laufendes Spiel streamen) und fragt dann laufend
// nach neuen Zuschauern (poll). Ein Zuschauer schickt sein Angebot (join) und wartet auf die Antwort (answered).

// So lange nach der letzten Abfrage des Kamera-Handys gilt der Stream noch als aktiv
export const STREAM_ALIVE_MS = 30 * 1000;
const WAIT_MAX_MS = 8000;
const WAIT_STEP_MS = 300;
const MAX_SDP = 20000;
const MAX_WAITING = 20;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const isSdp = (value: unknown): value is string => typeof value === 'string' && value.startsWith('v=0') && value.length <= MAX_SDP;
const owns = (req: Request) => ({ _id: req.params.id, 'stream.token': typeof req.body?.token === 'string' && req.body.token ? req.body.token : '-' });

// Fragt bis zu WAIT_MAX_MS nach, bis load etwas liefert
const waitFor = async <T>(req: Request, res: Response, load: () => Promise<T | null>): Promise<T | null> => {
    const deadline = Date.now() + Math.max(0, Math.min(Number(req.body?.wait ?? 0) || 0, WAIT_MAX_MS));
    let closed = false;
    res.on('close', () => { closed = true; });
    while (true) {
        const result = await load();
        if (result || closed || Date.now() + WAIT_STEP_MS > deadline) return result;
        await sleep(WAIT_STEP_MS);
    }
};

const start = async (req: Request, res: Response) => {
    try {
        const now = Date.now();
        const stream = { id: crypto.randomBytes(12).toString('hex'), token: crypto.randomBytes(18).toString('hex'), audio: !!req.body?.audio, startedAt: now, seenAt: now };
        // version: Live-Ticker und Knecht bekommen den Stream gleich mit
        const game = await LiveGame.findOneAndUpdate(
            { _id: req.params.id, status: { $in: ['live', 'saving'] } },
            { $set: { stream }, $inc: { version: 1 } },
        ).lean();
        if (!game) return res.status(404).json({ message: 'not found' });
        await pushLive('livestreams', game, pushEndpointOf(req));
        res.status(201).json({ streamId: stream.id, token: stream.token });
    } catch (error) {
        res.status(500).json({ error });
    }
};

const stop = async (req: Request, res: Response) => {
    try {
        await LiveGame.updateOne(owns(req), { $set: { stream: null }, $inc: { version: 1 } });
        res.status(200).json({});
    } catch (error) {
        res.status(500).json({ error });
    }
};

// Kamera-Handy: neue Zuschauer abholen. Haelt den Stream zugleich am Leben. 404 = ein anderes Handy streamt jetzt
const poll = async (req: Request, res: Response) => {
    try {
        const game = await LiveGame.findOneAndUpdate(owns(req), { $set: { 'stream.seenAt': Date.now() } }, { new: true }).select('stream').lean();
        const streamId = game?.stream?.id;
        if (!streamId) return res.status(404).json({ message: 'not found' });
        const viewers = await waitFor(req, res, async () => {
            const waiting = await LiveViewer.find({ streamId, taken: false }).limit(MAX_WAITING).lean();
            return waiting.length ? waiting : null;
        });
        if (viewers) await LiveViewer.updateMany({ _id: { $in: viewers.map(viewer => viewer._id) } }, { $set: { taken: true } });
        res.status(200).json({ viewers: (viewers ?? []).map(viewer => ({ id: String(viewer._id), offer: viewer.offer })) });
    } catch (error) {
        res.status(500).json({ error });
    }
};

// Kamera-Handy antwortet einem Zuschauer. answer null = kein Platz mehr
const answer = async (req: Request, res: Response) => {
    const sdp = req.body?.answer ?? null;
    if (sdp !== null && !isSdp(sdp)) return res.status(400).json({ message: 'invalid answer' });
    try {
        const game = await LiveGame.findOne(owns(req)).select('stream').lean();
        if (!game?.stream?.id) return res.status(404).json({ message: 'not found' });
        await LiveViewer.updateOne({ _id: String(req.body?.viewerId), streamId: game.stream.id }, { $set: { answer: sdp, rejected: sdp === null } });
        res.status(200).json({});
    } catch (error) {
        res.status(500).json({ error });
    }
};

const join = async (req: Request, res: Response) => {
    if (!isSdp(req.body?.offer)) return res.status(400).json({ message: 'invalid offer' });
    try {
        const game = await LiveGame.findById(req.params.id).select('stream').lean();
        if (!game?.stream?.id || (game.stream.seenAt ?? 0) < Date.now() - STREAM_ALIVE_MS) return res.status(404).json({ message: 'ended' });
        if (await LiveViewer.countDocuments({ streamId: game.stream.id, taken: false }) >= MAX_WAITING) return res.status(409).json({ message: 'full' });
        const viewer = await LiveViewer.create({ streamId: game.stream.id, offer: req.body.offer, createdAt: new Date() });
        res.status(201).json({ viewerId: String(viewer._id) });
    } catch (error) {
        res.status(500).json({ error });
    }
};

const answered = async (req: Request, res: Response) => {
    const viewerId = String(req.body?.viewerId ?? '');
    try {
        const viewer = await waitFor(req, res, async () => {
            const current = await LiveViewer.findById(viewerId).select('answer rejected').lean();
            return current?.answer || current?.rejected ? current : null;
        });
        if (viewer?.rejected) return res.status(409).json({ message: 'full' });
        res.status(200).json({ answer: viewer?.answer ?? null });
    } catch {
        res.status(404).json({ message: 'ended' });
    }
};

export default { start, stop, poll, answer, join, answered };
