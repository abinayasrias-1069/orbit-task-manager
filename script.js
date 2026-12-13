const STORAGE_KEY = "orbit-tasks-v1";

const taskList = document.querySelector("#taskList");
const emptyState = document.querySelector("#emptyState");
const modal = document.querySelector("#taskModal");
const form = document.querySelector("#taskForm");
const toast = document.querySelector("#toast");

let tasks = loadTasks();
let currentView = "all";
let currentFilter = "all";
let editingId = null;
let toastTimer;

function loadTasks() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function makeId() {
  return window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeText(value) {
  return String(value ?? "");
}

function formatDate(dateString) {
  if (!dateString) return "No due date";
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "No due date";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function todayString() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
}

function updateDate() {
  const now = new Date();
  document.querySelector("#todayDate").textContent = now.toLocaleDateString(undefined, {
    weekday: "short", month: "short", day: "numeric", year: "numeric"
  });
  document.querySelector("#year").textContent = now.getFullYear();
  const hour = now.getHours();
  document.querySelector("#greeting").textContent =
    hour < 12 ? "A FRESH START" : hour < 17 ? "KEEP YOUR MOMENTUM" : "WINDING DOWN";
  document.querySelector("#pageTitle").innerHTML =
    `${hour < 12 ? "Good morning." : hour < 17 ? "Good afternoon." : "Good evening."} <span>Let's make it count.</span>`;
}

function updateStats() {
  const total = tasks.length;
  const completed = tasks.filter(task => task.completed).length;
  const active = total - completed;
  const progress = total ? Math.round((completed / total) * 100) : 0;
  const todayTasks = tasks.filter(task => task.dueDate === todayString());
  const todayDone = todayTasks.filter(task => task.completed).length;
  const todayProgress = todayTasks.length ? Math.round(todayDone / todayTasks.length * 100) : 0;

  document.querySelector("#totalStat").textContent = total;
  document.querySelector("#activeStat").textContent = active;
  document.querySelector("#completedStat").textContent = completed;
  document.querySelector("#progressStat").textContent = progress;
  document.querySelector("#progressBar").style.width = `${progress}%`;
  document.querySelector("#allNavCount").textContent = total;
  document.querySelector("#allCount").textContent = total;
  document.querySelector("#todoCount").textContent = active;
  document.querySelector("#doneCount").textContent = completed;
  document.querySelector("#ringPercent").textContent = `${todayProgress}%`;
  document.querySelector("#progressRing").style.background =
    `conic-gradient(var(--primary) ${todayProgress * 3.6}deg, #eeedf6 0deg)`;
  document.querySelector("#todayDone").textContent = `${todayDone} of ${todayTasks.length}`;
  document.querySelector("#remainingText").textContent =
    todayTasks.length ? `${todayTasks.length - todayDone} left for today` : "No tasks due today.";
}

function getVisibleTasks() {
  const query = document.querySelector("#searchInput").value.trim().toLowerCase();
  const sort = document.querySelector("#sortSelect").value;
  let result = [...tasks];

  if (currentView === "today") result = result.filter(task => task.dueDate === todayString());
  if (currentView === "upcoming") result = result.filter(task => task.dueDate && task.dueDate > todayString() && !task.completed);
  if (currentView === "completed") result = result.filter(task => task.completed);

  if (currentFilter === "active") result = result.filter(task => !task.completed);
  if (currentFilter === "completed") result = result.filter(task => task.completed);

  if (query) {
    result = result.filter(task =>
      task.title.toLowerCase().includes(query) ||
      (task.description || "").toLowerCase().includes(query)
    );
  }

  if (sort === "due") {
    result.sort((a, b) => (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31"));
  } else if (sort === "priority") {
    const order = { high: 0, medium: 1, low: 2 };
    result.sort((a, b) => order[a.priority] - order[b.priority]);
  } else {
    result.sort((a, b) => b.createdAt - a.createdAt);
  }
  return result;
}

function createTaskElement(task) {
  const row = document.createElement("article");
  row.className = `task-row${task.completed ? " is-complete" : ""}`;

  const checkbox = document.createElement("input");
  checkbox.className = "task-check";
  checkbox.type = "checkbox";
  checkbox.checked = task.completed;
  checkbox.setAttribute("aria-label", `Mark ${task.title} as ${task.completed ? "not completed" : "completed"}`);
  checkbox.addEventListener("change", () => toggleTask(task.id));

  const main = document.createElement("div");
  main.className = "task-main";

  const title = document.createElement("span");
  title.className = "task-title";
  title.textContent = escapeText(task.title);
  main.append(title);

  if (task.description) {
    const description = document.createElement("p");
    description.className = "task-description";
    description.textContent = escapeText(task.description);
    main.append(description);
  }

  const meta = document.createElement("div");
  meta.className = "task-meta";

  const priority = document.createElement("span");
  priority.className = `priority-badge priority-${task.priority}`;
  priority.textContent = `${task.priority} priority`;
  meta.append(priority);

  const date = document.createElement("span");
  date.className = "task-date";
  date.textContent = formatDate(task.dueDate);
  meta.append(date);
  main.append(meta);

  const actions = document.createElement("div");
  actions.className = "task-actions";

  const edit = document.createElement("button");
  edit.className = "task-action";
  edit.type = "button";
  edit.textContent = "✎";
  edit.title = "Edit task";
  edit.setAttribute("aria-label", `Edit ${task.title}`);
  edit.addEventListener("click", () => openModal(task));

  const remove = document.createElement("button");
  remove.className = "task-action";
  remove.type = "button";
  remove.textContent = "×";
  remove.title = "Delete task";
  remove.setAttribute("aria-label", `Delete ${task.title}`);
  remove.addEventListener("click", () => deleteTask(task.id));

  actions.append(edit, remove);
  row.append(checkbox, main, actions);
  return row;
}

function renderTasks() {
  const visible = getVisibleTasks();
  taskList.replaceChildren(...visible.map(createTaskElement));
  emptyState.hidden = visible.length > 0;
  taskList.hidden = visible.length === 0;
  updateStats();
  renderPriorityTasks();
}

function renderPriorityTasks() {
  const container = document.querySelector("#priorityList");
  const highPriority = tasks
    .filter(task => task.priority === "high" && !task.completed)
    .sort((a, b) => (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31"))
    .slice(0, 3);

  container.replaceChildren(...highPriority.map(task => {
    const item = document.createElement("div");
    item.className = "priority-item";
    const marker = document.createElement("span");
    marker.className = "priority-marker";
    const label = document.createElement("span");
    label.textContent = task.title;
    item.append(marker, label);
    return item;
  }));
  document.querySelector("#priorityEmpty").hidden = highPriority.length > 0;
}

function setView(view) {
  currentView = view;
  currentFilter = "all";
  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  document.querySelectorAll(".filter-chip").forEach(button => {
    button.classList.toggle("active", button.dataset.filter === "all");
  });
  const labels = { all: "Overview", today: "Today", upcoming: "Upcoming", completed: "Completed" };
  document.querySelector("#breadcrumbTitle").textContent = labels[view];
  document.querySelector("#listHeading").textContent = view === "all" ? "Your tasks" : `${labels[view]} tasks`;
  renderTasks();
  document.querySelector("#sidebar").classList.remove("open");
}

function setFilter(filter) {
  currentFilter = filter;
  document.querySelectorAll(".filter-chip").forEach(button => {
    button.classList.toggle("active", button.dataset.filter === filter);
  });
  renderTasks();
}

function openModal(task = null) {
  editingId = task?.id ?? null;
  form.reset();
  document.querySelector("#modalTitle").textContent = task ? "Edit task" : "Create a task";
  document.querySelector("#saveTaskButton").innerHTML = task ? "Save changes <span>→</span>" : "Create task <span>→</span>";
  if (task) {
    document.querySelector("#taskTitle").value = task.title;
    document.querySelector("#taskDescription").value = task.description || "";
    document.querySelector("#taskDate").value = task.dueDate || "";
    document.querySelector("#taskPriority").value = task.priority;
  }
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  setTimeout(() => document.querySelector("#taskTitle").focus(), 50);
}

function closeModal() {
  modal.hidden = true;
  document.body.style.overflow = "";
  editingId = null;
  form.reset();
}

function handleSubmit(event) {
  event.preventDefault();
  const title = document.querySelector("#taskTitle").value.trim();
  if (!title) {
    document.querySelector("#taskTitle").focus();
    return;
  }

  const data = {
    title,
    description: document.querySelector("#taskDescription").value.trim(),
    dueDate: document.querySelector("#taskDate").value,
    priority: document.querySelector("#taskPriority").value
  };

  if (editingId) {
    tasks = tasks.map(task => task.id === editingId ? { ...task, ...data } : task);
    showToast("Task updated successfully");
  } else {
    tasks.unshift({
      id: makeId(),
      ...data,
      completed: false,
      createdAt: Date.now()
    });
    showToast("New task added");
  }

  saveTasks();
  closeModal();
  renderTasks();
}

function toggleTask(id) {
  tasks = tasks.map(task => task.id === id ? { ...task, completed: !task.completed } : task);
  saveTasks();
  renderTasks();
  showToast("Task status updated");
}

function deleteTask(id) {
  const task = tasks.find(item => item.id === id);
  if (!task) return;
  if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`)) return;
  tasks = tasks.filter(item => item.id !== id);
  saveTasks();
  renderTasks();
  showToast("Task deleted");
}

document.querySelector("#openTaskModal").addEventListener("click", () => openModal());
document.querySelector("#emptyAddTask").addEventListener("click", () => openModal());
document.querySelector("#closeModal").addEventListener("click", closeModal);
document.querySelector("#cancelModal").addEventListener("click", closeModal);
document.querySelector("#taskModal").addEventListener("click", event => {
  if (event.target === modal) closeModal();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !modal.hidden) closeModal();
});
form.addEventListener("submit", handleSubmit);
document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => setView(button.dataset.view));
});
document.querySelectorAll(".filter-chip").forEach(button => {
  button.addEventListener("click", () => setFilter(button.dataset.filter));
});
document.querySelector("#searchInput").addEventListener("input", renderTasks);
document.querySelector("#sortSelect").addEventListener("change", renderTasks);
document.querySelector("#mobileMenu").addEventListener("click", () => {
  document.querySelector("#sidebar").classList.toggle("open");
});
document.querySelector("#themeToggle").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem("orbit-theme", document.body.classList.contains("dark") ? "dark" : "light");
});

if (localStorage.getItem("orbit-theme") === "dark") document.body.classList.add("dark");

updateDate();
renderTasks();
