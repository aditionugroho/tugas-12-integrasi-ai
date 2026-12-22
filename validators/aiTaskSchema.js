const PRIORITIES = ["tinggi", "sedang", "rendah"];
const MAX_TITLE = 100;
const MAX_DESC = 500;
const MAX_INPUT = 500;

// ===== VALIDASI INPUT (sebelum teks dikirim ke model) =====
function validateInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, message: "Body request harus objek JSON" };
  }
  const { text } = body;
  if (typeof text !== "string" || text.trim().length === 0) {
    return { valid: false, message: "Field 'text' wajib diisi (string tidak kosong)" };
  }
  if (text.length > MAX_INPUT) {
    return { valid: false, message: `Field 'text' maksimal ${MAX_INPUT} karakter` };
  }
  return { valid: true };
}

// ===== UTIL =====
function stripJsonFences(raw) {
  if (typeof raw !== "string") return raw;
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1] : trimmed;
}

function safeParseJSON(raw) {
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch (e) {
    return { ok: false };
  }
}

function isValidDateString(s) {
  if (typeof s !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// ===== NORMALIZE OUTPUT MODEL =====
// Memvalidasi ulang SETIAP field terhadap skema, beri fallback bila tidak sesuai.
// Teks mentah model TIDAK PERNAH diteruskan ke response.
// Field di luar skema dibuang. Field 'status' selalu di-set backend, bukan model.
function normalize(rawModelOutput) {
  const fallback = {
    title: null,
    description: "",
    priority: "sedang",
    dueDate: null,
    status: "pending",
  };
  let warning = null;

  let parsed = rawModelOutput;
  if (typeof parsed === "string") {
    const res = safeParseJSON(stripJsonFences(parsed));
    if (!res.ok) {
      return {
        draft: fallback,
        warning: "Output model bukan JSON yang dapat dibaca; draf diisi nilai default dan teks mentah model tidak diteruskan.",
      };
    }
    parsed = res.value;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {
      draft: fallback,
      warning: "Output model bukan objek JSON; draf diisi nilai default dan teks mentah model tidak diteruskan.",
    };
  }

  const draft = {};

  // --- title: wajib string 1-100 karakter, selain itu null (user isi manual) ---
  const t = parsed.title;
  if (typeof t === "string" && t.trim().length > 0) {
    draft.title = t.trim().slice(0, MAX_TITLE);
  } else {
    draft.title = null;
    warning = warning || "Field 'title' tidak valid atau tidak ada; dikosongkan untuk diisi manual.";
  }

  // --- description: opsional, maks 500 karakter ---
  const d = parsed.description;
  draft.description = typeof d === "string" ? d.trim().slice(0, MAX_DESC) : "";

  // --- priority: harus salah satu dari enum, selain itu fallback "sedang" ---
  const p = parsed.priority;
  draft.priority =
    typeof p === "string" && PRIORITIES.includes(p.trim().toLowerCase())
      ? p.trim().toLowerCase()
      : "sedang";

  // --- dueDate: harus YYYY-MM-DD tanggal valid, selain itu null ---
  draft.dueDate = isValidDateString(parsed.dueDate) ? parsed.dueDate : null;

  // --- status: SELALU "pending", ditentukan backend, diabaikan dari model ---
  draft.status = "pending";

  // Hanya 5 field skema ini yang diteruskan; field lain dari model dibuang.
  return { draft, warning };
}

module.exports = { validateInput, normalize, PRIORITIES, MAX_INPUT, MAX_TITLE, MAX_DESC };
