"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const cors_1 = __importDefault(require("cors"));
const socket_io_1 = require("socket.io");
const data_1 = require("./data");
const PORT = Number(process.env.PORT) || 3001;
const ROUND_SECONDS = 60;
const app = (0, express_1.default)();
app.use((0, cors_1.default)());
app.get("/", (_req, res) => res.send("Guess game server is running"));
app.get("/health", (_req, res) => res.json({ ok: true }));
const httpServer = http_1.default.createServer(app);
const io = new socket_io_1.Server(httpServer, {
    cors: { origin: "*", methods: ["GET", "POST"], credentials: false },
    allowEIO3: true,
});
const rooms = new Map();
function genCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 4; i++)
        code += chars[Math.floor(Math.random() * chars.length)];
    if (rooms.has(code))
        return genCode();
    return code;
}
function publicRoom(room, viewerId) {
    // Hide the word from the guesser
    const round = { ...room.round };
    if (round.active && round.guesserId === viewerId) {
        round.word = null;
        round.imageUrl = null;
    }
    return {
        code: room.code,
        hostId: room.hostId,
        players: room.players,
        scores: room.scores,
        round,
        roundSeconds: room.roundSeconds,
    };
}
function broadcast(room) {
    for (const p of room.players) {
        io.to(p.id).emit("room:state", publicRoom(room, p.id));
    }
}
function endRound(room, winnerTeam) {
    if (!room.round.active)
        return;
    const word = room.round.word || "";
    if (winnerTeam)
        room.scores[winnerTeam] += 1;
    if (room.timer) {
        clearTimeout(room.timer);
        room.timer = null;
    }
    room.round = {
        active: false,
        guesserId: null,
        word: null,
        imageUrl: null,
        endsAt: null,
    };
    io.to(room.code).emit("round:ended", { word, winnerTeam });
    broadcast(room);
}
function findRoomBySocket(socketId) {
    console.log("Finding room for socket ID", socketId, "Rooms:", Array.from(rooms.values()));
    for (const room of rooms.values()) {
        if (room.players.some((p) => p.id === socketId))
            return room;
    }
    return undefined;
}
io.on("connection", (socket) => {
    socket.on("room:create", ({ name }) => {
        const code = genCode();
        const player = {
            id: socket.id,
            name: name.slice(0, 24),
            team: "A",
        };
        const room = {
            code,
            hostId: socket.id,
            players: [player],
            scores: { A: 0, B: 0 },
            round: {
                active: false,
                guesserId: null,
                word: null,
                imageUrl: null,
                endsAt: null,
            },
            roundSeconds: ROUND_SECONDS,
            timer: null,
        };
        rooms.set(code, room);
        socket.join(code);
        broadcast(room);
    });
    socket.on("room:join", ({ name, code }) => {
        const room = rooms.get(code);
        if (!room) {
            socket.emit("error:msg", "غرفة غير موجودة");
            return;
        }
        if (room.players.some((p) => p.id === socket.id))
            return;
        const teamA = room.players.filter((p) => p.team === "A").length;
        const teamB = room.players.filter((p) => p.team === "B").length;
        const team = teamA <= teamB ? "A" : "B";
        room.players.push({ id: socket.id, name: name.slice(0, 24), team });
        socket.join(code);
        broadcast(room);
    });
    socket.on("room:switchTeam", ({ team }) => {
        const room = findRoomBySocket(socket.id);
        if (!room)
            return;
        const p = room.players.find((x) => x.id === socket.id);
        if (p)
            p.team = team;
        broadcast(room);
    });
    socket.on("game:start", () => {
        const room = findRoomBySocket(socket.id);
        if (!room || room.hostId !== socket.id)
            return;
        if (room.players.length < 2) {
            socket.emit("error:msg", "تحتاج لاعبَين على الأقل");
            return;
        }
        io.to(room.code).emit("game:started");
        broadcast(room);
    });
    socket.on("round:start", ({ guesserId }) => {
        const room = findRoomBySocket(socket.id);
        console.log("Starting round in room", room, "with guesser", guesserId);
        if (!room || room.hostId !== socket.id)
            return;
        if (!room.players.some((p) => p.id === guesserId)) {
            socket.emit("error:msg", "اللاعب غير موجود");
            return;
        }
        if (room.timer)
            clearTimeout(room.timer);
        const endsAt = Date.now() + room.roundSeconds * 1000;
        const { word, imageUrl } = data_1.goals[Math.floor(Math.random() * data_1.goals.length)];
        room.round = {
            active: true,
            guesserId,
            word: word.slice(0, 80),
            imageUrl: imageUrl.slice(0, 2000),
            endsAt,
        };
        room.timer = setTimeout(() => endRound(room, null), room.roundSeconds * 1000);
        broadcast(room);
    });
    socket.on("round:award", ({ team }) => {
        const room = findRoomBySocket(socket.id);
        if (!room || room.hostId !== socket.id)
            return;
        endRound(room, team);
    });
    socket.on("round:skip", () => {
        const room = findRoomBySocket(socket.id);
        if (!room || room.hostId !== socket.id)
            return;
        endRound(room, null);
    });
    socket.on("disconnect", () => {
        const room = findRoomBySocket(socket.id);
        if (!room)
            return;
        room.players = room.players.filter((p) => p.id !== socket.id);
        if (room.players.length === 0) {
            if (room.timer)
                clearTimeout(room.timer);
            rooms.delete(room.code);
            return;
        }
        if (room.hostId === socket.id) {
            room.hostId = room.players[0].id;
        }
        if (room.round.active && room.round.guesserId === socket.id) {
            endRound(room, null);
        }
        else {
            broadcast(room);
        }
    });
});
httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Guess game server listening on 0.0.0.0:${PORT}`);
});
