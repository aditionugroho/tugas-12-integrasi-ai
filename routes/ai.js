const express = require("express");
const router = express.Router();
const { authenticateToken } = require("../middleware/auth");
const { validateInput, normalize } = require("../validators/aiTaskSchema");
const { generateTaskDraftText } = require("../services/groqClient");

// POST /api/ai/parse-task
// Pola autentikasi SAMA dengan /api/tasks: middleware authenticateToken.
// Alur: validasi input -> panggil provider AI -> normalize() -> kirim draf ke frontend.
// Hasil HANYA draf untuk form, TIDAK menyimpan apa pun ke database.
router.post("/parse-task", authenticateToken, async (req, res) => {
  // 1) Validasi input SEBELUM teks dikirim ke model
  const inputCheck = validateInput(req.body);
  if (!inputCheck.valid) {
    return res.status(400).json({ message: inputCheck.message });
  }

  // 2) Panggil provider AI (key hanya tinggal di service)
  const todayStr = new Date().toISOString().slice(0, 10);
  let rawOutput;
  try {
    rawOutput = await generateTaskDraftText(req.body.text.trim(), todayStr);
  } catch (e) {
    if (e.code === "AI_KEY_MISSING") {
      return res.status(503).json({ message: "Layanan AI belum dikonfigurasi: GROQ_API_KEY kosong di .env backend" });
    }
    if (e.code === "AI_TIMEOUT") {
      return res.status(504).json({ message: "Provider AI tidak merespons dalam batas waktu, coba lagi nanti" });
    }
    if (e.code === "AI_NETWORK") {
      return res.status(502).json({ message: "Gagal menghubungi provider AI, periksa koneksi lalu coba lagi" });
    }
    if (e.code === "AI_PROVIDER_ERROR") {
      if (e.status === 401 || e.status === 403) {
        return res.status(502).json({ message: "API key Groq tidak valid atau tidak berhak akses — periksa GROQ_API_KEY di .env backend" });
      }
      return res.status(502).json({ message: `Provider AI mengembalikan error (status ${e.status})` });
    }
    return res.status(502).json({ message: "Kesalahan tak terduga saat memanggil layanan AI" });
  }

  // 3) Validasi ulang SETIAP field output model terhadap skema.
  //    Teks mentah model tidak pernah diteruskan; field invalid -> fallback.
  const { draft, warning } = normalize(rawOutput);

  res.json({
    message: "Draf tugas berhasil dibuat (masih draf, belum tersimpan)",
    draft,
    ...(warning ? { warning } : {}),
  });
});

module.exports = router;
