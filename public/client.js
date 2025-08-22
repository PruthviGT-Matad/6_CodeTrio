const socket = io();

// DOM Elements
const editor = document.getElementById('editor');
const historyList = document.getElementById('history');
const commentsList = document.getElementById('comments');
const commentInput = document.getElementById('commentInput');
const addCommentBtn = document.getElementById('addComment');
const versionLabel = document.getElementById('version');
const onlineList = document.getElementById('online');
const nameInput = document.getElementById('name');

const branchSelect = document.getElementById('branchSelect');
const newBranchInput = document.getElementById('newBranch');
const createBranchBtn = document.getElementById('createBranch');
const mergeSourceSelect = document.getElementById('mergeSource');
const mergeTargetSelect = document.getElementById('mergeTarget');
const mergeBtn = document.getElementById('mergeBtn');

// Track local state
let currentBranch = 'main';

// ---- Bootstrap ----
socket.on('doc:bootstrap', ({ text, version, history, comments }) => {
  editor.value = text;
  versionLabel.textContent = `v${version}`;
  renderHistory(history);
  renderComments(comments);
});

// ---- Branch List ----
socket.on('branch:list', (branches) => {
  branchSelect.innerHTML = '';
  mergeSourceSelect.innerHTML = '';
  mergeTargetSelect.innerHTML = '';
  branches.forEach(b => {
    const option = document.createElement('option');
    option.value = b;
    option.textContent = b;
    branchSelect.appendChild(option);

    mergeSourceSelect.appendChild(option.cloneNode(true));
    mergeTargetSelect.appendChild(option.cloneNode(true));
  });
  branchSelect.value = currentBranch;
});

// ---- Real-time Updates ----
socket.on('doc:state', ({ branch, text, version, history, comments }) => {
  if (branch !== currentBranch) return;
  editor.value = text;
  versionLabel.textContent = `v${version}`;
  renderHistory(history);
  renderComments(comments);
});

socket.on('presence:update', (users) => {
  onlineList.innerHTML = '';
  users.forEach(u => {
    const li = document.createElement('li');
    li.textContent = u;
    onlineList.appendChild(li);
  });
});

// ---- Editing ----
editor.addEventListener('input', () => {
  socket.emit('doc:edit', { text: editor.value });
});

// ---- Comments ----
addCommentBtn.addEventListener('click', () => {
  const text = commentInput.value.trim();
  if (!text) return;
  socket.emit('comment:add', { text });
  commentInput.value = '';
});

// ---- Set Name ----
nameInput.addEventListener('blur', () => {
  socket.emit('user:setName', nameInput.value);
});

// ---- Branch Handling ----
branchSelect.addEventListener('change', () => {
  const name = branchSelect.value;
  currentBranch = name;
  socket.emit('branch:switch', { name });
});

createBranchBtn.addEventListener('click', () => {
  const name = newBranchInput.value.trim();
  if (!name) return;
  socket.emit('branch:create', { name });
  newBranchInput.value = '';
});

mergeBtn.addEventListener('click', () => {
  const source = mergeSourceSelect.value;
  const target = mergeTargetSelect.value;
  if (source && target && source !== target) {
    socket.emit('branch:merge', { source, target });
  }
});

// ---- Render Helpers ----
function renderHistory(history) {
  historyList.innerHTML = '';
  history.slice().reverse().forEach(item => {
    const li = document.createElement('li');
    li.textContent = `v${item.version} – ${item.note} (${item.author})`;
    li.style.cursor = 'pointer';
    li.addEventListener('click', () => {
      socket.emit('version:restore', { id: item.id });
    });
    historyList.appendChild(li);
  });
}

function renderComments(comments) {
  commentsList.innerHTML = '';
  comments.forEach(c => {
    const li = document.createElement('li');
    li.textContent = `${c.author}: ${c.text}`;
    commentsList.appendChild(li);
  });
}
