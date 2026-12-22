const API = "http://localhost:3000/api";
const token = localStorage.getItem("token");

if (!token) {
  window.location.href = "login.html";
}

function setUserInfo() {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  document.getElementById("userInfo").textContent = `Halo, ${user.username} (${user.role})`;
}

function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.location.href = "login.html";
}

// Escape teks sebelum masuk ke innerHTML (title/description bisa berisi karakter HTML)
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

async function loadTasks() {
  const res = await fetch(`${API}/tasks`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      logout();
    }
    return;
  }
  const tasks = await res.json();
  const tbody = document.querySelector("#taskTable tbody");
  tbody.innerHTML = "";
  tasks.forEach((t) => {
    const tr = document.createElement("tr");
    const prio = t.priority || "sedang";
    tr.innerHTML = `
      <td>${esc(t.title)}</td>
      <td>${esc(t.description)}</td>
      <td><span class="badge badge-${prio}">${esc(prio)}</span></td>
      <td>${t.dueDate ? esc(t.dueDate) : "-"}</td>
      <td>${esc(t.status)}</td>
      <td>
        <button onclick="updateTask('${t.id}')">Ubah Status</button>
        <button class="btn-danger" onclick="deleteTask('${t.id}')">Hapus</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// ===== Fitur AI: Pengurai Tugas Cerdas =====
// Kirim teks bebas ke /api/ai/parse-task, hasilnya HANYA DRAF
// yang mengisi form di bawah. User review/edit dulu, baru klik "Buat Tugas".
async function aiParseTask() {
  const input = document.getElementById("aiInput");
  const msg = document.getElementById("aiMsg");
  const btn = document.getElementById("aiParseBtn");
  const text = input.value.trim();

  msg.className = "msg";
  msg.textContent = "";
  if (!text) {
    msg.textContent = "Tulis dulu deskripsi tugas dalam satu kalimat.";
    input.focus();
    return;
  }

  btn.disabled = true;
  btn.textContent = "AI sedang menyusun draf...";
  try {
    const res = await fetch(`${API}/ai/parse-task`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text }),
    });
    const data = await res.json();

    if (!res.ok) {
      msg.textContent = data.message || "Gagal membuat draf tugas.";
      return;
    }

    // Isi form dengan draf (human-in-the-loop: user masih bisa mengedit)
    document.getElementById("taskTitle").value = data.draft.title || "";
    document.getElementById("taskDesc").value = data.draft.description || "";
    document.getElementById("taskPriority").value = data.draft.priority || "sedang";
    document.getElementById("taskDueDate").value = data.draft.dueDate || "";

    if (data.draft.title) {
      msg.className = "msg success";
      msg.textContent =
        data.message + " Periksa dan edit draf di bawah, lalu klik \u201CBuat Tugas\u201D untuk menyimpan." +
        (data.warning ? ` (Catatan: ${data.warning})` : "");
    } else {
      msg.className = "msg warning";
      msg.textContent =
        (data.warning || "Judul tidak terdeteksi.") + " Isi judul secara manual di form di bawah.";
      document.getElementById("taskTitle").focus();
    }
    document.getElementById("taskTitle").scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (e) {
    msg.textContent = "Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.";
  } finally {
    btn.disabled = false;
    btn.textContent = "Buat Draf dengan AI";
  }
}

async function createTask() {
  const title = document.getElementById("taskTitle").value;
  const description = document.getElementById("taskDesc").value;
  const priority = document.getElementById("taskPriority").value;
  const dueDate = document.getElementById("taskDueDate").value || null;

  const res = await fetch(`${API}/tasks`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ title, description, priority, dueDate }),
  });
  const data = await res.json();
  const msg = document.getElementById("taskMsg");
  msg.className = "msg " + (res.ok ? "success" : "");
  msg.textContent = data.message;
  if (res.ok) {
    document.getElementById("taskTitle").value = "";
    document.getElementById("taskDesc").value = "";
    document.getElementById("taskPriority").value = "sedang";
    document.getElementById("taskDueDate").value = "";
    document.getElementById("aiInput").value = "";
    document.getElementById("aiMsg").textContent = "";
    loadTasks();
  }
}

async function updateTask(id) {
  const status = prompt("Masukkan status baru (pending/in progress/selesai):");
  if (!status) return;

  const res = await fetch(`${API}/tasks/${id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });
  const data = await res.json();
  alert(data.message);
  if (res.ok) loadTasks();
}

async function deleteTask(id) {
  if (!confirm("Yakin ingin menghapus tugas ini?")) return;
  const res = await fetch(`${API}/tasks/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  alert(data.message);
  if (res.ok) loadTasks();
}

document.getElementById("logoutBtn").addEventListener("click", logout);

setUserInfo();
loadTasks();
