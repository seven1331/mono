const { createServer } = require("http");
const next = require("next");
const { Server } = require("socket.io");
const { getToken } = require("next-auth/jwt");
const { PrismaClient } = require("@prisma/client");

const dev = process.env.NODE_ENV !== "production";
const port = parseInt(process.env.PORT || "3000", 10);
const hostname = process.env.HOSTNAME_BIND || "0.0.0.0";
const MAX_CONTENT = 1_000_000;

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();
const prisma = new PrismaClient();

const parseCookies = (header = "") =>
  Object.fromEntries(
    header
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const index = part.indexOf("=");
        const value = part.slice(index + 1);
        try {
          return [part.slice(0, index), decodeURIComponent(value)];
        } catch {
          return [part.slice(0, index), value];
        }
      })
  );

/** Права пользователя на проект: "edit" | "view" | null */
async function permission(projectId, userId) {
  const [user, project] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
    prisma.project.findUnique({
      where: { id: projectId },
      select: { ownerId: true, members: { where: { userId }, select: { role: true } } }
    })
  ]);
  if (!user || !project) return null;
  if (project.ownerId === userId || user.role === "ADMIN") return "edit";
  const member = project.members[0];
  if (!member) return null;
  return member.role === "EDITOR" ? "edit" : "view";
}

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    handle(req, res);
  });

  const io = new Server(httpServer, {
    maxHttpBufferSize: 2_000_000,
    cors: process.env.NEXTAUTH_URL ? { origin: process.env.NEXTAUTH_URL, credentials: true } : undefined
  });

  // Только авторизованные пользователи
  io.use(async (socket, nextMiddleware) => {
    try {
      const token = await getToken({
        req: { headers: socket.request.headers, cookies: parseCookies(socket.request.headers.cookie) },
        secret: process.env.NEXTAUTH_SECRET
      });
      if (!token || !token.id) return nextMiddleware(new Error("unauthorized"));
      socket.data.userId = token.id;
      socket.data.name = token.name || "user";
      socket.data.rights = {};
      nextMiddleware();
    } catch {
      nextMiddleware(new Error("unauthorized"));
    }
  });

  const broadcastPresence = async (room, fileId) => {
    const sockets = await io.in(room).fetchSockets();
    const seen = new Map();
    for (const s of sockets) seen.set(s.data.userId, { id: s.data.userId, name: s.data.name });
    io.to(room).emit("presence", { fileId, users: Array.from(seen.values()) });
  };

  io.on("connection", (socket) => {
    // ---- файлы ----
    socket.on("join-file", async (fileId, ack) => {
      if (typeof fileId !== "string") return;
      try {
        const file = await prisma.file.findUnique({ where: { id: fileId }, select: { projectId: true } });
        const right = file ? await permission(file.projectId, socket.data.userId) : null;
        if (!right) return typeof ack === "function" && ack({ ok: false });
        socket.data.rights[`file:${fileId}`] = right;
        await socket.join(`file:${fileId}`);
        if (typeof ack === "function") ack({ ok: true, right });
        broadcastPresence(`file:${fileId}`, fileId);
      } catch {
        if (typeof ack === "function") ack({ ok: false });
      }
    });

    socket.on("leave-file", (fileId) => {
      if (typeof fileId !== "string") return;
      socket.leave(`file:${fileId}`);
      delete socket.data.rights[`file:${fileId}`];
      broadcastPresence(`file:${fileId}`, fileId);
    });

    socket.on("code-change", (payload) => {
      if (!payload || typeof payload.fileId !== "string" || typeof payload.content !== "string") return;
      if (payload.content.length > MAX_CONTENT) return;
      if (socket.data.rights[`file:${payload.fileId}`] !== "edit") return;
      socket.to(`file:${payload.fileId}`).emit("code-update", {
        fileId: payload.fileId,
        content: payload.content
      });
    });

    // ---- доска: клиенты получают сигнал и перечитывают её через защищённый API ----
    socket.on("join-project", async (projectId, ack) => {
      if (typeof projectId !== "string") return;
      const right = await permission(projectId, socket.data.userId).catch(() => null);
      if (!right) return typeof ack === "function" && ack({ ok: false });
      socket.data.rights[`project:${projectId}`] = right;
      await socket.join(`project:${projectId}`);
      if (typeof ack === "function") ack({ ok: true });
    });

    socket.on("board-changed", (projectId) => {
      if (typeof projectId !== "string") return;
      if (socket.data.rights[`project:${projectId}`] !== "edit") return;
      socket.to(`project:${projectId}`).emit("board-changed", projectId);
    });

    socket.on("disconnecting", () => {
      for (const room of socket.rooms) {
        if (room.startsWith("file:")) {
          setTimeout(() => broadcastPresence(room, room.slice(5)), 50);
        }
      }
    });
  });

  httpServer.listen(port, hostname, () => {
    console.log(`mono ready on http://localhost:${port}`);
  });
});
