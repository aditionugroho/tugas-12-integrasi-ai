# DESAIN INTEGRASI LAYANAN AI BERBASIS API
## Tugas 12 — Lanjutan Aplikasi Task Manager (Pekan 11)

**Stack:** Node.js + Express.js + JWT (jsonwebtoken + bcryptjs) + JSON file storage + Vanilla HTML/CSS/JS
**Fitur baru:** "Pengurai Tugas Cerdas" (AI Task Parser)

---

## 1. Diagram Arsitektur

### Mermaid

```mermaid
flowchart TD
    subgraph Browser["BROWSER (Tidak Dipercaya)"]
        A["dashboard.html\nForm Draf Tugas + tombol AI"]
    end

    subgraph Backend["BACKEND EXPRESS (Tepercaya)"]
        B["middleware/auth.js\nauthenticateToken (JWT)"]
        C["routes/ai.js\nPOST /api/ai/parse-task\nvalidasi input + system prompt"]
        D["normalize(rawModelOutput)\nvalidasi ulang tiap field"]
        E["routes/tasks.js\nPOST /api/tasks (sudah ada)"]
    end

    subgraph Provider["PROVIDER AI EKSTERNAL (Groq)"]
        F["api.groq.com/openai/v1\n/chat/completions"]
    end

    subgraph Storage["PENYIMPANAN"]
        G[("data.json")]
    end

    A -- "1. Bearer JWT + teks bebas" --> B
    B --> C
    C -- "2. HTTPS request\nAPI key di header Authorization" --> F
    F -- "3. Respons JSON mentah dari model" --> C
    C --> D
    D -- "4. JSON tervalidasi skema\n(hanya draf, TIDAK disimpan)" --> A
    A -- "5. User review / edit draf" --> A
    A -- "6. Klik Simpan: Bearer JWT + data final" --> B
    B --> E
    E --> G
```

### ASCII

```
┌──────────────────────────┐
│  BROWSER (dashboard.html)│
│  - user ketik teks bebas │
│  - form draf (state JS)  │
│  - tombol Konfirmasi     │
└───────────┬──────────────┘
            │  ① POST /api/ai/parse-task  (Authorization: Bearer <JWT>)
════════════ TB-1 ════════════════  TRUST BOUNDARY 1 (frontend ↔ backend)
            │  ② JWT diverifikasi middleware authenticateToken
┌───────────▼──────────────┐
│  BACKEND EXPRESS          │
│  - validasi input (skema) │
│  - susun system prompt    │
│  - panggil provider AI    │
│  - normalize() output     │
└───────────┬──────────────┘
            │  ③ HTTPS POST api.groq.com (Authorization: Bearer <GROQ_API_KEY>)
════════════ TB-2 ════════════════  TRUST BOUNDARY 2 (backend ↔ provider eksternal)
            │  ④ model balas JSON
┌───────────▼──────────────┐
│  GROQ API (eksternal)     │
└───────────┬──────────────┘
            │  ⑤ JSON mentah → normalize() → JSON tervalidasi → ke browser
            │  ⑥ user edit draf → klik Simpan → POST /api/tasks (JWT)
            │  ⑦ tugas tersimpan di data.json
```

---

## 2. Trust Boundary (Batas Kepercayaan)

| ID | Batas | Sisi Tidak Terpercaya | Mitigasi |
|----|-------|----------------------|----------|
| **TB-1** | Browser ↔ Backend | Semua input dari browser (termasuk JWT dan teks tugas) dianggap tidak terpercaya | Middleware `authenticateToken` (pola sama dengan endpoint lain) + validasi skema input sebelum teks diteruskan ke model |
| **TB-2** | Backend ↔ Provider AI (Groq) | Output model dianggap tidak terpercaya (bisa menyimpang, bisa mengandung hasil prompt injection) | `normalize()` memvalidasi ulang SETIAP field output terhadap skema; field tidak valid → fallback/default; teks mentah tidak pernah diteruskan |

Prinsip: teks dari user **dan** jawaban dari model keduanya melewati validasi di sisi backend sebelum dipakai.

---

## 3. Penyimpanan API Key

| Hal | Keterangan |
|----|------------|
| Lokasi key | File `.env` di root backend: `GROQ_API_KEY=gsk_...` (dibaca via `process.env`) |
| File contoh | `.env.example` berisi `GROQ_API_KEY=` **tanpa** value asli |
| .gitignore | `.env` dan `node_modules/` wajib masuk `.gitignore` agar tidak ter-commit |
| Pemakaian key | HANYA di satu tempat: request HTTPS dari `routes/ai.js` ke Groq, dalam header `Authorization: Bearer <key>` |
| Konfirmasi | Key **TIDAK PERNAH** muncul di: file mana pun di folder `public/` (frontend), respons API, console.log, maupun repository Git. Frontend hanya berkomunikasi dengan backend sendiri (`/api/ai/parse-task`) dan tidak pernah tahu alamat/key Groq |

---

## 4. Fitur AI: "Pengurai Tugas Cerdas" (Smart Task Parser)

**Domain aplikasi:** Task Management → fitur yang paling alami adalah mengubah deskripsi tugas bebas menjadi field terstruktur.

**Alur user:** user mengetik satu kalimat bebas, contoh:

> "besok jam 9 kirim laporan ke dosen, penting banget jangan telat"

AI mengubahnya menjadi draf terstruktur:

```json
{
  "title": "Kirim laporan ke dosen",
  "description": "Dikumpulkan besok pukul 09:00, prioritas penting, jangan terlambat",
  "priority": "tinggi",
  "dueDate": "2026-12-23",
  "status": "pending"
}
```

**Skema output (kontrak backend — dipakai untuk validasi input dan normalize output):**

| Field | Tipe | Aturan | Fallback |
|-------|------|--------|----------|
| `title` | string | wajib, 1–100 karakter, teks biasa | `null` → frontend minta user isi manual |
| `description` | string | opsional, maks 500 karakter | `""` (string kosong) |
| `priority` | enum | salah satu dari `tinggi`, `sedang`, `rendah` | `"sedang"` |
| `dueDate` | string \| null | format `YYYY-MM-DD` tanggal valid, atau `null` | `null` |
| `status` | string | selalu `"pending"` (di-set backend, bukan model) | `"pending"` |

**Mengapa field `status` tidak diberikan ke model:** backend yang menentukan nilai tetap ini agar output model tidak bisa mengubah state awal tugas — contoh kecil mitigasi Insecure Output Handling.

**Alur human-in-the-loop:**
1. Respons AI → mengisi form sebagai **draf** (state sementara di JS)
2. User men-review dan boleh mengedit tiap field
3. User klik **Konfirmasi/Simpan** → baru POST `/api/tasks` (endpoint lama, pola auth sama)
4. Tersimpan ke `data.json`

**Pilihan provider: Groq** — alasan singkat: API kompatibel format OpenAI (cukup satu `fetch` ke `/chat/completions`), tier gratis, latensi rendah, tidak perlu SDK tambahan untuk Node.js. (Detail implementasi di Tahap 2.)

---

## 5. Keputusan Desain Keamanan (ringkasan sebelum implementasi)

1. **Satu pintu autentikasi** — endpoint AI memakai `authenticateToken` yang sama persis dengan `/api/tasks`, tidak ada pola auth baru.
2. **Validasi dua lapis** — input divalidasi skema SEBELUM dikirim ke model; output model divalidasi ulang oleh `normalize()` SETELAH diterima.
3. **Key hanya tinggal di backend** — `.env` + `.gitignore`, frontend tidak pernah melihat key maupun alamat provider.
4. **Output dipaksa ke skema** — model diminta keluarkan JSON, tapi kepercayaan final ada di `normalize()` backend: field hilang/format salah → fallback; teks aneh ("HACKED") → tidak pernah lolos.
5. **AI hanya draf** — tidak ada jalur langsung dari respons AI ke database; penyimpanan tetap lewat endpoint lama atas konfirmasi user.
