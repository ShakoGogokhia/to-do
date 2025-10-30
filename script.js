const $$ = (sel, root = document) => root.querySelector(sel);
const $$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const STATUS = {
  STARTED: "დაწყებული",
  PROGRESS: "მიმდინარე",
  DONE: "დასრულებული",
};
const PRIORITY = { HIGH: "high", MED: "medium", LOW: "low" };

const todayISO = () => new Date().toISOString().slice(0, 10);
const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;

const getLists = () => JSON.parse(localStorage.getItem("lists_v4")) || [];
const saveLists = (lists) =>
  localStorage.setItem("lists_v4", JSON.stringify(lists));


function mapStatus(s) {
  if (s === STATUS.STARTED || s === "STARTED" || s === "დაწყებული")
    return STATUS.STARTED;
  if (s === STATUS.PROGRESS || s === "PROGRESS" || s === "მიმდინარე")
    return STATUS.PROGRESS;
  if (s === STATUS.DONE || s === "DONE" || s === "დასრულებული")
    return STATUS.DONE;
  return STATUS.STARTED;
}
function normalizeList(list) {
  if (!list || !Array.isArray(list.tasks)) return list;
  list.tasks.forEach((t) => {
    t.status = mapStatus(t.status);
    if (!Array.isArray(t.subtasks)) t.subtasks = [];
  });
  return list;
}
function normalizeAllLists() {
  const lists = getLists();
  lists.forEach(normalizeList);
  saveLists(lists);
}
/* ---------------------------------------------------------------- */

(() => {
  const key = "todo_theme";
  const saved = localStorage.getItem(key);
  if (saved === "dark") document.documentElement.classList.add("dark");
  $("#toggle-theme").addEventListener("click", () => {
    document.documentElement.classList.toggle("dark");
    localStorage.setItem(
      key,
      document.documentElement.classList.contains("dark") ? "dark" : "light"
    );
  });
})();

document.addEventListener("DOMContentLoaded", () => {
  normalizeAllLists();
  $("#add-list").addEventListener("click", createList);
  $("#search-input").addEventListener("input", filterAll);
  renderAll();
});

function $(id) {
  return document.getElementById(id.replace(/^#/, ""));
}

function createList() {
  const title = $("#list-title-input").value.trim();
  if (!title) return;
  const lists = getLists();
  lists.push({
    id: uid(),
    title,
    tasks: [],
    view: "list",
    sortMode: "manual",
    filter: "all",
  });
  saveLists(lists);
  $("#list-title-input").value = "";
  renderAll();
}

function renderAll() {
  const container = $("#lists-container");
  container.innerHTML = "";
  const lists = getLists();
  lists.forEach((list) =>
    container.appendChild(renderListCard(normalizeList(list)))
  );
  filterAll();
}

function renderListCard(list) {
  const card = document.createElement("section");
  card.className = "list";
  card.dataset.listId = list.id;

  const header = document.createElement("div");
  header.className = "list-header";
  const title = document.createElement("h2");
  title.className = "list-title";
  title.textContent = list.title;

  const actions = document.createElement("div");
  actions.className = "list-actions";
  const renameBtn = button("✏️", "სათაურის შეცვლა", () => renameList(list.id));
  const delBtn = button("🗑️", "სიის წაშლა", () => removeList(list.id));
  actions.append(renameBtn, delBtn);
  header.append(title, actions);

  const toolbar = document.createElement("div");
  toolbar.className = "toolbar";

  const filterSel = select(
    [
      ["all", "ყველა"],
      ["overdue", "ვადაგასული"],
      ["today", "დღევანდელი"],
    ],
    list.filter,
    (e) => {
      setListProp(list.id, "filter", e.target.value);
      rerenderList(list.id);
    }
  );

  const sortBtn = button(
    "🔄 დალაგება",
    "დალაგება: სტატუსი → პრიორიტეტი → თარიღი → ხელით",
    () => cycleSort(list.id)
  );
  const clearBtn = button(
    "წაშალე დასრულებული",
    "დასრულებულების წაშლა",
    () => clearCompleted(list.id),
    "danger"
  );
  const exportBtn = button(
    "⬇️ ექსპორტი",
    "JSON ექსპორტი",
    () => exportList(list.id),
    "violet"
  );

  toolbar.append(filterSel, sortBtn, clearBtn, exportBtn);

  const view = document.createElement("div");
  view.className = "view-switch";
  const listBtn = button("📝 სია", "სიის ხედი", () =>
    setListProp(list.id, "view", "list")
  );
  const kanbanBtn = button("📦 კანბანი", "კანბანის ხედი", () =>
    setListProp(list.id, "view", "kanban")
  );
  if (list.view === "list") listBtn.classList.add("active");
  else kanbanBtn.classList.add("active");
  view.append(listBtn, kanbanBtn);

  const progress = document.createElement("div");
  progress.className = "progress";
  const progressFill = document.createElement("div");
  progress.append(progressFill);

  const add = document.createElement("div");
  add.className = "add-task";
  add.innerHTML = `
    <input class="add-text" type="text" placeholder="დაამატე ტასკი...">
    <select class="add-pri">
      <option value="high">მაღალი</option>
      <option value="medium" selected>საშუალო</option>
      <option value="low">დაბალი</option>
    </select>
    <input class="add-due" type="date" value="${todayISO()}">
    <button class="add-btn">დამატება</button>
  `;

  const content = document.createElement("div");
  content.className = "content";

  card.append(header, view, toolbar, progress, add, content);

  add.querySelector(".add-btn").addEventListener("click", () => {
    const text = add.querySelector(".add-text").value.trim();
    if (!text) return;
    const priority = add.querySelector(".add-pri").value;
    const due = add.querySelector(".add-due").value || null;
    const newTask = {
      id: uid(),
      text,
      status: STATUS.STARTED,
      priority,
      due,
      createdAt: Date.now(),
      subtasks: [],
    };
    addTask(list.id, newTask);
    add.querySelector(".add-text").value = "";
  });

  renderListContent(card, list);
  updateProgress(card, list);

  return card;
}

function rerenderList(listId) {
  const card = $$$(".list").find((el) => el.dataset.listId === listId);
  if (!card) return;
  const lists = getLists();
  const list = normalizeList(lists.find((l) => l.id === listId));
  renderListContent(card, list);
  updateProgress(card, list);
}

function renderListContent(card, list) {
  const container = card.querySelector(".content");
  container.innerHTML = "";

  if (list.view === "list") {
    const ul = document.createElement("div");
    ul.className = "tasks";
    filtered(list).forEach((task) =>
      ul.appendChild(renderTaskRow(list.id, task))
    );
    container.appendChild(ul);
    enableListDrag(ul, list.id);
  } else {
    const kb = document.createElement("div");
    kb.className = "kanban";
    kb.appendChild(renderKanbanCol(list, STATUS.STARTED, "დაწყებული"));
    kb.appendChild(renderKanbanCol(list, STATUS.PROGRESS, "მიმდინარე"));
    kb.appendChild(renderKanbanCol(list, STATUS.DONE, "დასრულებული"));
    container.appendChild(kb);
  }

  const [btnList, btnKanban] = card.querySelectorAll(".view-switch button");
  btnList.classList.toggle("active", list.view === "list");
  btnKanban.classList.toggle("active", list.view === "kanban");
}

function renderKanbanCol(list, status, title) {
  const col = document.createElement("div");
  col.className = "kanban-col";
  col.dataset.status = status;

  const h = document.createElement("p");
  h.className = "kanban-title";
  h.textContent = title;

  const ul = document.createElement("div");
  ul.className = "kanban-list";

  filtered(list)
    .filter((t) => mapStatus(t.status) === mapStatus(status))
    .forEach((t) => ul.appendChild(renderTaskRow(list.id, t)));

  col.append(h, ul);
  enableKanbanDrag(ul, list.id, status);
  return col;
}


function renderTaskRow(listId, task) {
  const el = document.createElement("div");
  el.className = "task";
  el.draggable = true;
  el.dataset.taskId = task.id;

  const main = document.createElement("div");
  main.className = "task-main";

  const status = document.createElement("span");
  status.className = `badge status ${statusClass(task.status)}`;
  status.textContent = mapStatus(task.status);
  status.title = "სტატუსის შეცვლა";
  status.addEventListener("click", () => {
    updateTask(listId, task.id, { status: nextStatus(task.status) });
  });

  const txt = document.createElement("span");
  txt.textContent = task.text;

  const pri = document.createElement("span");
  pri.className = `badge pri ${task.priority}`;
  pri.textContent = priorityText(task.priority);

  const due = document.createElement("span");
  due.className = `badge ${isOverdue(task) ? "overdue" : "due"}`;
  due.textContent = task.due ? formatDateKa(task.due) : "თარიღი არაა";
  due.title = "თარიღის შეცვლა";
  due.addEventListener("click", () => {
    const d = prompt("შეიყვანე თარიღი (YYYY-MM-DD):", task.due || todayISO());
    if (d !== null && d.match(/^\d{4}-\d{2}-\d{2}$/))
      updateTask(listId, task.id, { due: d });
  });

  main.append(status, txt, pri, due);

  const actions = document.createElement("div");
  actions.className = "task-actions";
  const edit = button(
    "✏️",
    "ჩასწორება",
    () => {
      const nt = prompt("შეიყვანე ახალი ტექსტი:", task.text);
      if (nt && nt.trim()) updateTask(listId, task.id, { text: nt.trim() });
    },
    "edit"
  );
  const del = button(
    "🗑️",
    "ტასკის წაშლა",
    () => removeTask(listId, task.id),
    "del"
  );
  actions.append(edit, del);
  el.append(main, actions);


  if (!Array.isArray(task.subtasks)) task.subtasks = [];

  const subWrap = document.createElement("div");
  subWrap.className = "subtasks";

  task.subtasks.forEach((st) =>
    subWrap.appendChild(renderSubtask(listId, task.id, st))
  );

  const addSub = document.createElement("div");
  addSub.className = "add-subtask";
  addSub.innerHTML = `
    <input type="text" placeholder="დაამატე ქვეტასკი...">
    <button title="დამატება">➕</button>
  `;
  addSub.querySelector("button").addEventListener("click", () => {
    const input = addSub.querySelector("input");
    const txt = input.value.trim();
    if (!txt) return;

    const lists = getLists();
    const list = lists.find((l) => l.id === listId);
    const parent = list.tasks.find((t) => t.id === task.id);
    if (!Array.isArray(parent.subtasks)) parent.subtasks = [];
    parent.subtasks.push({ id: uid(), text: txt, done: false });
    saveLists(lists);
    input.value = "";
    rerenderList(listId);
  });

  subWrap.append(addSub);
  el.append(subWrap);
  return el;
}

function renderSubtask(listId, parentId, st) {
  const div = document.createElement("div");
  div.className = "subtask";
  div.dataset.subId = st.id;
  const chk = document.createElement("input");
  chk.type = "checkbox";
  chk.checked = !!st.done;
  chk.addEventListener("change", () => {
    saveSubtasks(listId, parentId);
  });
  const span = document.createElement("span");
  span.textContent = st.text;
  if (st.done) span.style.textDecoration = "line-through";
  div.append(chk, span);
  return div;
}

function saveSubtasks(listId, parentId) {
  const lists = getLists();
  const list = lists.find((l) => l.id === listId);
  const parent = list?.tasks.find((t) => t.id === parentId);
  if (!parent) return;


  const subEls = document.querySelectorAll(
    `.list[data-list-id="${listId}"] .task[data-task-id="${parentId}"] .subtask`
  );

  parent.subtasks = Array.from(subEls).map((el) => ({
    id: el.dataset.subId || uid(),
    text: el.querySelector("span").textContent,
    done: el.querySelector("input").checked,
  }));

  saveLists(lists);
  rerenderList(listId);
}



function button(text, title, fn, cls) {
  const b = document.createElement("button");
  b.textContent = text;
  b.title = title;
  if (cls) b.classList.add(cls);
  b.addEventListener("click", fn);
  return b;
}
function select(options, value, onChange) {
  const s = document.createElement("select");
  options.forEach(([val, label]) => {
    const o = document.createElement("option");
    o.value = val;
    o.textContent = label;
    if (val === value) o.selected = true;
    s.appendChild(o);
  });
  s.addEventListener("change", onChange);
  return s;
}

function setListProp(listId, key, val) {
  const lists = getLists();
  const list = lists.find((l) => l.id === listId);
  list[key] = val;
  saveLists(lists);
  rerenderList(listId);
}

function renameList(listId) {
  const lists = getLists();
  const list = lists.find((l) => l.id === listId);
  const nt = prompt("ახალი სათაური:", list.title);
  if (nt && nt.trim()) {
    list.title = nt.trim();
    saveLists(lists);
    rerenderList(listId);
  }
}

function removeList(listId) {
  if (!confirm("დარწმუნებული ხარ, რომ გსურს სიის წაშლა?")) return;
  let lists = getLists().filter((l) => l.id !== listId);
  saveLists(lists);
  renderAll();
}

function exportList(listId) {
  const list = getLists().find((l) => l.id === listId);
  const blob = new Blob([JSON.stringify(list, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${list.title}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function addTask(listId, task) {
  const lists = getLists();
  const list = lists.find((l) => l.id === listId);
  if (!Array.isArray(task.subtasks)) task.subtasks = [];
  task.status = mapStatus(task.status);
  list.tasks.push(task);
  saveLists(lists);
  rerenderList(listId);
}

function removeTask(listId, taskId) {
  const lists = getLists();
  const list = lists.find((l) => l.id === listId);
  list.tasks = list.tasks.filter((t) => t.id !== taskId);
  saveLists(lists);
  rerenderList(listId);
}

function updateTask(listId, taskId, patch) {
  const lists = getLists();
  const list = lists.find((l) => l.id === listId);
  const task = list.tasks.find((t) => t.id === taskId);
  if ("status" in patch) patch.status = mapStatus(patch.status);
  Object.assign(task, patch);
  if (!Array.isArray(task.subtasks)) task.subtasks = [];
  saveLists(lists);
  rerenderList(listId);
}

function clearCompleted(listId) {
  const lists = getLists();
  const list = lists.find((l) => l.id === listId);
  list.tasks = list.tasks.filter((t) => mapStatus(t.status) !== STATUS.DONE);
  saveLists(lists);
  rerenderList(listId);
}

function filtered(list) {
  let arr = [...list.tasks];
  if (list.sortMode === "status") {
    arr.sort((a, b) => statusOrder(a.status) - statusOrder(b.status));
  } else if (list.sortMode === "priority") {
    arr.sort((a, b) => priorityOrder(a.priority) - priorityOrder(b.priority));
  } else if (list.sortMode === "due") {
    arr.sort((a, b) =>
      (a.due || "9999-12-31").localeCompare(b.due || "9999-12-31")
    );
  }
  if (list.filter === "overdue") {
    arr = arr.filter(isOverdue);
  } else if (list.filter === "today") {
    const t = todayISO();
    arr = arr.filter((x) => x.due === t);
  }
  return arr;
}

function cycleSort(listId) {
  const lists = getLists();
  const list = lists.find((l) => l.id === listId);
  const order = ["status", "priority", "due", "manual"];
  const next = order[(order.indexOf(list.sortMode) + 1) % order.length];
  list.sortMode = next;
  saveLists(lists);
  rerenderList(listId);
}

function updateProgress(card, list) {
  const done = list.tasks.filter(
    (t) => mapStatus(t.status) === STATUS.DONE
  ).length;
  const total = list.tasks.length || 1;
  card.querySelector(".progress > div").style.width = `${
    (done / total) * 100
  }%`;
}

function enableListDrag(container, listId) {
  container.addEventListener("dragstart", (e) => {
    const t = e.target.closest(".task");
    if (!t) return;
    t.classList.add("dragging");
  });
  container.addEventListener("dragend", (e) => {
    const t = e.target.closest(".task");
    if (!t) return;
    t.classList.remove("dragging");
    persistOrder(container, listId);
  });
  container.addEventListener("dragover", (e) => {
    e.preventDefault();
    const after = getAfter(container, e.clientY);
    const dragging = container.querySelector(".dragging");
    if (!dragging) return;
    if (after == null) container.appendChild(dragging);
    else container.insertBefore(dragging, after);
  });
}

function getAfter(container, y) {
  const els = [...container.querySelectorAll(".task:not(.dragging)")];
  return els.reduce(
    (closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset)
        return { offset, element: child };
      return closest;
    },
    { offset: -Infinity }
  ).element;
}

function persistOrder(container, listId) {
  const idsInDom = [...container.querySelectorAll(".task")].map(
    (t) => t.dataset.taskId
  );
  const lists = getLists();
  const list = lists.find((l) => l.id === listId);
  list.tasks.sort((a, b) => idsInDom.indexOf(a.id) - idsInDom.indexOf(b.id));
  saveLists(lists);
}

function enableKanbanDrag(listEl, listId, status) {
  listEl.addEventListener("dragstart", (e) => {
    const t = e.target.closest(".task");
    if (!t) return;
    t.classList.add("dragging");
  });
  listEl.addEventListener("dragend", (e) => {
    const t = e.target.closest(".task");
    if (!t) return;
    t.classList.remove("dragging");
    persistOrder(listEl, listId);
  });
  listEl.addEventListener("dragover", (e) => {
    e.preventDefault();
    const after = getAfter(listEl, e.clientY);
    const dragging = document.querySelector(".task.dragging");
    if (!dragging) return;
    if (dragging.parentElement !== listEl) {
      listEl.insertBefore(dragging, after || null);
      const taskId = dragging.dataset.taskId;
      updateTask(listId, taskId, { status });
    } else {
      if (after == null) listEl.appendChild(dragging);
      else listEl.insertBefore(dragging, after);
    }
  });
}

function filterAll() {
  const q = $("#search-input").value.toLowerCase();
  $$$(".list").forEach((listEl) => {
    const listId = listEl.dataset.listId;
    const lists = getLists();
    const list = lists.find((l) => l.id === listId);
    const title = list.title.toLowerCase();
    const matchTask = list.tasks.some((t) => t.text.toLowerCase().includes(q));
    listEl.style.display =
      q === "" || title.includes(q) || matchTask ? "" : "none";
  });
}

function nextStatus(s) {
  s = mapStatus(s);
  if (s === STATUS.STARTED) return STATUS.PROGRESS;
  if (s === STATUS.PROGRESS) return STATUS.DONE;
  return STATUS.STARTED;
}
function statusClass(s) {
  s = mapStatus(s);
  if (s === STATUS.STARTED) return "started";
  if (s === STATUS.PROGRESS) return "progress";
  return "completed";
}
function statusOrder(s) {
  s = mapStatus(s);
  if (s === STATUS.STARTED) return 1;
  if (s === STATUS.PROGRESS) return 2;
  return 3;
}
function priorityOrder(p) {
  if (p === "high") return 1;
  if (p === "medium") return 2;
  return 3;
}
function priorityText(p) {
  if (p === "high") return "მაღალი";
  if (p === "medium") return "საშუალო";
  return "დაბალი";
}
function isOverdue(task) {
  if (!task.due) return false;
  const today = todayISO();
  return mapStatus(task.status) !== STATUS.DONE && task.due < today;
}
function formatDateKa(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${y} წელი ${parseInt(m, 10)} თვე ${parseInt(d, 10)} დღე`;
}
