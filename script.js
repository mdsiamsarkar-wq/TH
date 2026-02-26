import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import {
  getFirestore, collection, addDoc, onSnapshot, deleteDoc, doc, updateDoc
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "stst-tasks.firebaseapp.com",
  projectId: "stst-tasks",
  storageBucket: "stst-tasks.firebasestorage.app",
  messagingSenderId: "988063492667",
  appId: "1:988063492667:web:a7d3ee4833b087d1d30a1e"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const taskInput = document.getElementById("taskInput");
const taskCategory = document.getElementById("taskCategory");
const addBtn = document.getElementById("addBtn");
const themeToggle = document.getElementById("themeToggle");
const appContainer = document.getElementById("appContainer");

// Small helper: categories list including new daily/weekly
const CATEGORIES = ["simi", "siam", "daily", "weekly", "together"];

// --------------------
// RANDOM BACKGROUNDS
// --------------------
const lightGradients = [
  "linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)",
  "linear-gradient(135deg, #e0c3fc 0%, #8ec5fc 100%)",
  "linear-gradient(135deg, #fad0c4 0%, #ffd1ff 100%)",
  "linear-gradient(135deg, #84fab0 0%, #8fd3f4 100%)",
  "linear-gradient(135deg, #a1c4fd 0%, #c2e9fb 100%)"
];
const darkGradients = [
  "linear-gradient(135deg, #1f1c2c 0%, #928dab 100%)",
  "linear-gradient(135deg, #0f2027 0%, #203a43 50%, #2c5364 100%)",
  "linear-gradient(135deg, #141e30 0%, #243b55 100%)",
  "linear-gradient(135deg, #4b134f 0%, #c94b4b 100%)",
  "linear-gradient(135deg, #232526 0%, #414345 100%)"
];

function setRandomBackground(){
  const isDark = document.body.classList.contains("dark");
  const palettes = isDark ? darkGradients : lightGradients;
  const randomBg = palettes[Math.floor(Math.random() * palettes.length)];
  document.body.style.backgroundImage = randomBg;
}

// UI Bump animation
function triggerScreenBump(){
  appContainer.classList.remove('bump');
  void appContainer.offsetWidth;
  appContainer.classList.add('bump');
  setTimeout(()=> appContainer.classList.remove('bump'), 200);
}

// --------------------
// DARK MODE & INITIAL LOAD
// --------------------
if (localStorage.getItem("theme") === "dark") {
  document.body.classList.add("dark");
  themeToggle.textContent = "☀";
}
setRandomBackground();

themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem("theme", document.body.classList.contains("dark") ? "dark" : "light");
  themeToggle.textContent = document.body.classList.contains("dark") ? "☀" : "🌙";
  setRandomBackground();
  triggerScreenBump();
});

// --------------------
// SECTION TITLE EDITING (persists in localStorage per user/browser)
const SECTION_TITLE_KEY = "stst_section_titles";

function loadSectionTitles(){
  const stored = JSON.parse(localStorage.getItem(SECTION_TITLE_KEY) || "{}");
  CATEGORIES.forEach(cat => {
    const el = document.querySelector(`.section-title[data-key="${cat}"]`);
    if (el) {
      el.textContent = stored[cat] || el.textContent;
    }
  });
}

function saveSectionTitle(cat, newText){
  const stored = JSON.parse(localStorage.getItem(SECTION_TITLE_KEY) || "{}");
  stored[cat] = newText;
  localStorage.setItem(SECTION_TITLE_KEY, JSON.stringify(stored));
}

document.querySelectorAll('.edit-section').forEach(btn => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.key;
    const span = document.querySelector(`.section-title[data-key="${key}"]`);
    if (!span) return;
    const current = span.textContent;
    const newText = prompt("Edit section title:", current);
    if (!newText || newText.trim() === "") return;
    span.textContent = newText.trim();
    saveSectionTitle(key, newText.trim());
    triggerScreenBump();
  });
});

loadSectionTitles();

// --------------------
// ADD TASK
// --------------------
async function addTask(){
  const text = taskInput.value.trim();
  const category = taskCategory.value;
  if (!text) return;

  triggerScreenBump();

  await addDoc(collection(db, "tasks"), {
    text: text,
    category: category,
    done: false,
    timestamp: Date.now(),
    order: Date.now()
  });

  taskInput.value = "";
}

addBtn.addEventListener("click", addTask);
taskInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") addTask();
});

// --------------------
// REALTIME LISTENER
// --------------------
let tasksArray = [];

onSnapshot(collection(db, "tasks"), (snapshot) => {
  // Prepare lists and counts for all categories
  const lists = {};
  const counts = { global: { total: 0, done: 0 } };
  CATEGORIES.forEach(cat => {
    lists[cat] = "";
    counts[cat] = { total: 0, done: 0 };
  });

  tasksArray = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
    .sort((a,b) => (a.order || a.timestamp) - (b.order || b.timestamp));

  tasksArray.forEach((task) => {
    const cat = task.category || "together";
    if (!counts[cat]) {
      counts[cat] = { total: 0, done: 0 };
      lists[cat] = "";
    }

    counts[cat].total++;
    counts.global.total++;
    if (task.done) {
      counts[cat].done++;
      counts.global.done++;
    }

    // Protect single quotes inside inline onclicks
    const safeText = (task.text || "").replace(/'/g, "\\'");

    lists[cat] += `
      <li id="task-${task.id}" data-id="${task.id}" data-order="${task.order || task.timestamp}" draggable="true">
        <div class="task-info">
          <span class="drag-handle">≡</span>
          <span class="task-text ${task.done ? "done" : ""}">${task.text}</span>
        </div>
        <div class="actions">
          <button class="action-btn" onclick="toggleTask('${task.id}', ${task.done})">✔</button>
          <button class="action-btn" onclick="editTask('${task.id}', '${safeText}')">✏</button>
          <button class="action-btn delete-btn" onclick="deleteTask('${task.id}')">❌</button>
        </div>
      </li>
    `;
  });

  // Put HTML into lists (for categories that exist on page)
  CATEGORIES.forEach(cat => {
    const listEl = document.getElementById(`list-${cat}`);
    if (listEl) listEl.innerHTML = lists[cat];
  });

  // global stats
  document.getElementById("totalCount").textContent = counts.global.total;
  document.getElementById("doneCount").textContent = counts.global.done;
  document.getElementById("remainingCount").textContent = counts.global.total - counts.global.done;

  // per-section stats + progress
  CATEGORIES.forEach(cat => {
    const statEl = document.getElementById(`stats-${cat}`);
    const progEl = document.getElementById(`progress-${cat}`);
    if (statEl) {
      const cTotal = counts[cat].total || 0;
      const cDone = counts[cat].done || 0;
      const percentage = cTotal === 0 ? 0 : (cDone / cTotal) * 100;
      statEl.textContent = `${cDone} / ${cTotal} Completed`;
      if (progEl) progEl.style.width = `${percentage}%`;
    }
  });

  attachDragAndDrop();
});

// --------------------
// ACTIONS
// --------------------
window.toggleTask = async (id, currentStatus) => {
  triggerScreenBump();
  await updateDoc(doc(db, "tasks", id), { done: !currentStatus });
};

window.deleteTask = async (id) => {
  triggerScreenBump();
  const taskElement = document.getElementById(`task-${id}`);
  if (taskElement) {
    taskElement.classList.add('removing');
    setTimeout(async () => {
      await deleteDoc(doc(db, "tasks", id));
    }, 300);
  } else {
    await deleteDoc(doc(db, "tasks", id));
  }
};

window.editTask = async (id, oldText) => {
  const newText = prompt("Edit your task:", oldText);
  if (!newText || newText.trim() === "") return;
  triggerScreenBump();
  const taskElement = document.getElementById(`task-${id}`);
  if (taskElement) taskElement.classList.add('editing');
  await updateDoc(doc(db, "tasks", id), { text: newText.trim() });
  setTimeout(() => { if (taskElement) taskElement.classList.remove('editing'); }, 300);
};

// --------------------
// DRAG & DROP (Manual Swap + category moves)
// --------------------
function attachDragAndDrop(){
  const lists = document.querySelectorAll('.droppable-list');
  const items = document.querySelectorAll('li[draggable="true"]');

  items.forEach(item => {
    item.addEventListener('dragstart', () => item.classList.add('dragging'));
    item.addEventListener('dragend', () => item.classList.remove('dragging'));
  });

  lists.forEach(list => {
    list.addEventListener('dragover', e => {
      e.preventDefault();
      const afterElement = getDragAfterElement(list, e.clientY);
      const draggable = document.querySelector('.dragging');
      if (draggable) {
        if (afterElement == null) list.appendChild(draggable);
        else list.insertBefore(draggable, afterElement);
      }
    });

    list.addEventListener('drop', async e => {
      e.preventDefault();
      const draggable = document.querySelector('.dragging');
      if (!draggable) return;

      triggerScreenBump();

      const newCategory = list.parentElement.dataset.category;
      const taskId = draggable.dataset.id;

      const prev = draggable.previousElementSibling;
      const next = draggable.nextElementSibling;

      let newOrder;
      if (!prev && !next) newOrder = Date.now();
      else if (!prev) newOrder = parseFloat(next.dataset.order) - 1000;
      else if (!next) newOrder = parseFloat(prev.dataset.order) + 1000;
      else newOrder = (parseFloat(prev.dataset.order) + parseFloat(next.dataset.order)) / 2;

      // Update category and order in Firestore
      await updateDoc(doc(db, "tasks", taskId), { category: newCategory, order: newOrder });

      // If it's moving into daily or weekly, add a short shake/pulse to those sections for UX feedback
      if (newCategory === "daily" || newCategory === "weekly") {
        const sec = document.querySelector(`.task-section[data-category="${newCategory}"]`);
        if (sec) {
          sec.classList.add('shake');
          setTimeout(()=> sec.classList.remove('shake'), 700);
        }
      }
    });
  });
}

function getDragAfterElement(container, y) {
  const draggableElements = [...container.querySelectorAll('li:not(.dragging)')];
  return draggableElements.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) {
      return { offset: offset, element: child };
    } else {
      return closest;
    }
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}

// --------------------
// load previously saved section titles at start
loadSectionTitles();

// End of script.js