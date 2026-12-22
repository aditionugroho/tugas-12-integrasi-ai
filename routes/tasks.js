const express = require("express");
const router = express.Router();
const { readData, writeData } = require("../db");
const { authenticateToken } = require("../middleware/auth");
const { PRIORITIES } = require("../validators/aiTaskSchema");

// Validasi field tambahan (priority, dueDate) dari sisi server:
// nilai dari browser (termasuk hasil draf AI yang sudah diedit user) tetap tidak dipercaya mentah.
function sanitizePriority(p) {
  return typeof p === "string" && PRIORITIES.includes(p.trim().toLowerCase())
    ? p.trim().toLowerCase()
    : "sedang";
}

function sanitizeDueDate(d) {
  if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const dt = new Date(d + "T00:00:00Z");
  return !isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === d ? d : null;
}

router.get("/", authenticateToken, (req, res) => {
  const data = readData();
  let tasks = data.tasks;

  if (req.user.role !== "admin") {
    tasks = tasks.filter((t) => t.userId === req.user.id);
  }

  res.json(tasks);
});

router.post("/", authenticateToken, (req, res) => {
  const { title, description, priority, dueDate } = req.body;

  if (!title || typeof title !== "string" || title.trim().length === 0) {
    return res.status(400).json({ message: "Judul tugas wajib diisi" });
  }

  const data = readData();
  const newTask = {
    id: Date.now().toString(),
    title: title.trim().slice(0, 100),
    description: typeof description === "string" ? description.trim().slice(0, 500) : "",
    priority: sanitizePriority(priority),
    dueDate: sanitizeDueDate(dueDate),
    status: "pending",
    userId: req.user.id,
    createdAt: new Date().toISOString(),
  };

  data.tasks.push(newTask);
  writeData(data);

  res.status(201).json({ message: "Tugas berhasil dibuat", task: newTask });
});

router.get("/:id", authenticateToken, (req, res) => {
  const data = readData();
  const task = data.tasks.find((t) => t.id === req.params.id);

  if (!task) {
    return res.status(404).json({ message: "Tugas tidak ditemukan" });
  }

  if (req.user.role !== "admin" && task.userId !== req.user.id) {
    return res.status(403).json({ message: "Akses ditolak ke tugas ini" });
  }

  res.json(task);
});

router.put("/:id", authenticateToken, (req, res) => {
  const { title, description, status, priority, dueDate } = req.body;

  const data = readData();
  const taskIndex = data.tasks.findIndex((t) => t.id === req.params.id);

  if (taskIndex === -1) {
    return res.status(404).json({ message: "Tugas tidak ditemukan" });
  }

  const task = data.tasks[taskIndex];

  if (req.user.role !== "admin" && task.userId !== req.user.id) {
    return res.status(403).json({ message: "Akses ditolak ke tugas ini" });
  }

  data.tasks[taskIndex] = {
    ...task,
    title: title !== undefined ? (typeof title === "string" ? title.trim().slice(0, 100) : task.title) : task.title,
    description: description !== undefined ? (typeof description === "string" ? description.trim().slice(0, 500) : task.description) : task.description,
    status: status !== undefined ? status : task.status,
    priority: priority !== undefined ? sanitizePriority(priority) : task.priority,
    dueDate: dueDate !== undefined ? sanitizeDueDate(dueDate) : task.dueDate,
    updatedAt: new Date().toISOString(),
  };

  writeData(data);

  res.json({ message: "Tugas berhasil diperbarui", task: data.tasks[taskIndex] });
});

router.delete("/:id", authenticateToken, (req, res) => {
  const data = readData();
  const taskIndex = data.tasks.findIndex((t) => t.id === req.params.id);

  if (taskIndex === -1) {
    return res.status(404).json({ message: "Tugas tidak ditemukan" });
  }

  const task = data.tasks[taskIndex];

  if (task.userId !== req.user.id) {
    return res.status(403).json({ message: "Akses ditolak ke tugas ini" });
  }

  data.tasks.splice(taskIndex, 1);
  writeData(data);

  res.json({ message: "Tugas berhasil dihapus" });
});

module.exports = router;
