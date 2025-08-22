const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const { v4: uuidv4 } = require('uuid');

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

app.use(express.static('public'));
app.use(express.json());

// ---- Branches Setup ----
let branches = {
  main: {
    docText: 'Welcome! Start typing...',
    version: 1,
    history: [
      { id: uuidv4(), version: 1, text: 'Welcome! Start typing...', author: 'system', ts: Date.now(), note: 'Initial' }
    ],
    comments: []
  }
};

let userBranch = {};
const onlineUsers = new Map();

// ---- Helper ----
function broadcastBranchState(branchName) {
  const b = branches[branchName];
  io.emit('doc:state', {
    branch: branchName,
    text: b.docText,
    version: b.version,
    history: b.history,
    comments: b.comments
  });
}

// ---- Socket.IO ----
io.on('connection', (socket) => {
  // Default guest name
  onlineUsers.set(socket.id, `Guest-${String(socket.id).slice(0, 5)}`);
  userBranch[socket.id] = 'main';

  // Send branches + initial bootstrap
  socket.emit('branch:list', Object.keys(branches));
  const b = branches['main'];
  socket.emit('doc:bootstrap', { text: b.docText, version: b.version, history: b.history, comments: b.comments });
  io.emit('presence:update', Array.from(onlineUsers.values()));

  // Set name
  socket.on('user:setName', (name) => {
    onlineUsers.set(socket.id, name?.trim() || onlineUsers.get(socket.id));
    io.emit('presence:update', Array.from(onlineUsers.values()));
  });

  // ---- Branch Handling ----
  socket.on('branch:create', ({ name }) => {
    if (!name || branches[name]) return;
    const base = branches[userBranch[socket.id]];
    branches[name] = JSON.parse(JSON.stringify(base));
    io.emit('branch:list', Object.keys(branches));
  });

  socket.on('branch:switch', ({ name }) => {
    if (!branches[name]) return;
    userBranch[socket.id] = name;
    const b = branches[name];
    socket.emit('doc:bootstrap', { text: b.docText, version: b.version, history: b.history, comments: b.comments });
  });

  socket.on('branch:merge', ({ source, target }) => {
    if (!branches[source] || !branches[target]) return;
    const src = branches[source];
    const tgt = branches[target];
    tgt.docText = src.docText;
    tgt.version += 1;
    const author = onlineUsers.get(socket.id) || 'unknown';
    tgt.history.push({
      id: uuidv4(),
      version: tgt.version,
      text: tgt.docText,
      author,
      ts: Date.now(),
      note: `Merged branch ${source} into ${target} by ${author}`
    });
    broadcastBranchState(target);
  });

  // ---- Document Editing ----
  socket.on('doc:edit', ({ text }) => {
    const branch = branches[userBranch[socket.id]];
    const author = onlineUsers.get(socket.id) || 'unknown';
    branch.docText = text;
    branch.version += 1;
    branch.history.push({
      id: uuidv4(),
      version: branch.version,
      text: branch.docText,
      author,
      ts: Date.now(),
      note: `Edited by ${author}`
    });
    broadcastBranchState(userBranch[socket.id]);
  });

  // ---- Version Restore / Rollback ----
  function restoreVersion(versionId) {
    const branch = branches[userBranch[socket.id]];
    const item = branch.history.find(h => h.id === versionId);
    if (!item) return;
    const author = onlineUsers.get(socket.id) || 'unknown';
    branch.docText = item.text;
    branch.version += 1;
    branch.history.push({
      id: uuidv4(),
      version: branch.version,
      text: branch.docText,
      author,
      ts: Date.now(),
      note: `Restored to v${item.version} by ${author}`
    });
    broadcastBranchState(userBranch[socket.id]);
  }

  socket.on('version:restore', ({ id }) => restoreVersion(id));
  socket.on('rollback', ({ versionId }) => restoreVersion(versionId));

  // ---- Comments ----
  socket.on('comment:add', ({ text }) => {
    const branch = branches[userBranch[socket.id]];
    const author = onlineUsers.get(socket.id) || 'unknown';
    branch.comments.push({ id: uuidv4(), author, text, ts: Date.now() });
    broadcastBranchState(userBranch[socket.id]);
  });

  // ---- Disconnect ----
  socket.on('disconnect', () => {
    onlineUsers.delete(socket.id);
    delete userBranch[socket.id];
    io.emit('presence:update', Array.from(onlineUsers.values()));
  });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
