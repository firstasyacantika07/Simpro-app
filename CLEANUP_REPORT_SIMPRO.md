# LAPORAN CLEANUP PROJECT SIMPRO (`CLEANUP_REPORT_SIMPRO.md`)

**Tanggal Cleanup:** 2026-12-06  
**Lokasi Proyek:** `E:\KULIAH\Magang\simpro-app`  
**Acuan:** `AUDIT_UNUSED_FILES_SIMPRO.md`  
**Prinsip Pelaksanaan:** Bertahap (Frontend → Backend → Dependency → Artefak Non-Skema → Pengujian Docker & MySQL Live) tanpa mengubah UI/UX, alur bisnis, hak akses role, maupun struktur/data database.

---

## 1. Daftar File yang Berhasil Dihapus

### A. Frontend (Komponen Usang, Wrapper Duplikat, Utilitas & Aset — 17 File)
1. `frontend/src/components/ProtectedRoutes.jsx` (digantikan `AuthAndRoleGuard` di `App.jsx`)
2. `frontend/src/components/HeaderProfile.jsx` (digantikan `ProjectHeader.jsx` + `ProfileEditModal.jsx`)
3. `frontend/src/components/Sidebar.jsx` (digantikan `AppSidebar.jsx`)
4. `frontend/src/components/SuperAdminSidebar.jsx` (digantikan `AppSidebar.jsx`)
5. `frontend/src/components/workspace/DynamicSidebar.jsx` (digantikan `AppSidebar.jsx`)
6. `frontend/src/components/workspace/AdminProyekPages.jsx` (wrapper re-export duplikat 1 baris; halaman asli `pages/workspace/AdminProyekPages.jsx` dipertahankan)
7. `frontend/src/components/MosSection.jsx` (digantikan halaman workspace per role)
8. `frontend/src/components/ProgressSection.jsx` (digantikan halaman workspace per role)
9. `frontend/src/components/SitesSection.jsx` (digantikan `GlobalPortalPage.jsx` + `ProjectManagerPages.jsx`)
10. `frontend/src/utils/rbac.jsx` (hanya di-import oleh `MosSection.jsx` & `ProgressSection.jsx` yang sudah dihapus)
11. `frontend/public/Background.jpg` (duplikat 3,07 MB dari `frontend/src/assets/Background.jpg` yang dipakai `AuthLayout.jsx`)
12. `frontend/public/foto.jpg` (2,36 MB — hanya direferensikan oleh `SitesSection.jsx`)
13. `frontend/public/ytp532.jpg` (391 KB — tidak direferensikan di mana pun)
14. `frontend/public/icons.svg` (aset template Vite tidak terpakai)
15. `frontend/src/assets/hero.png` (aset template Vite tidak terpakai)
16. `frontend/src/assets/react.svg` (aset template Vite tidak terpakai)
17. `frontend/src/assets/vite.svg` (aset template Vite tidak terpakai)

### B. Backend, Keamanan Env & Artefak Non-Skema (5 File + 3 Direktori Kosong/Vendor Root)
18. `backend/src/hooks/useRealWeather.js` + direktori kosong `backend/src/hooks/` (React hook salah penempatan di backend, 0 referensi)
19. `backend/.env-example2` (mengandung secret hardcoded dan tidak ter-ignore; diganti dengan `backend/.env.example` berisi placeholder aman)
20. `backend/database/init.sql` + direktori `backend/database/` (skema V1 prototype yang sudah digantikan `database/migrations/01`–`06`)
21. `backup_simpro.sql` (dump header kosong 16 baris / 1.606 byte)
22. Direktori kosong `database/init.sql/`
23. Root `package.json`, `package-lock.json`, dan folder root `node_modules/` (sisa instalasi nyasar di root; runtime hanya memakai `backend/` & `frontend/`)

> **Total file dihapus:** **23 file** (+ 1 file template aman baru `backend/.env.example`, dan direktori kosong `backend/src/hooks/`, `backend/database/`, `database/init.sql/`, serta root `node_modules/`).

---

## 2. Daftar Dependency yang Berhasil Dihapus

| Lokasi | Package Dihapus | Alasan | Status Lockfile |
|---|---|---|---|
| `backend/package.json` | `bcrypt` (`^6.0.0`, beserta 2 sub-dependency terkait) | Tidak pernah di-import; seluruh backend memakai `bcryptjs` (`^3.0.3`). | `backend/package-lock.json` diperbarui via `npm uninstall bcrypt --offline` |
| Root `package.json` | `exceljs`, `jspdf`, `jspdf-autotable`, `pdfkit` (seluruh manifest root) | Tidak ada source code di root; package yang dibutuhkan sudah ada di `backend/package.json` dan `frontend/package.json`. | Root `package-lock.json` & root `node_modules/` dihapus |

*Catatan: `jspdf` dan `jspdf-autotable` pada `frontend/package.json` **tetap dipertahankan** karena digunakan aktif di `frontend/src/pages/workspace/ProjectManagerPages.jsx` (`handleExportProgressPdf`).*

---

## 3. Daftar Kode yang Berhasil Dikonsolidasikan

1. **Konsolidasi Route Progress (`backend/src/index.js`, `backend/src/routes/fiturRoutes.js`, `backend/src/controllers/fiturController.js`):**
   - Menghapus mount ganda `app.use('/api/fitur', authenticateToken, progressRoutes);` pada `backend/src/index.js` agar `progressRoutes` hanya terpasang satu kali di prefix `/api` (`/api/progress*`).
   - Menghapus handler `listProgress`, `createProgress`, dan `syncBuildingAndProjectProgress` duplikat yang ter-shadow dari `fiturRoutes.js` & `fiturController.js`, sehingga `fiturRoutes.js` berfokus pada endpoint `/api/fitur/mos` (dan `progressController.js` menjadi sumber tunggal logic progress harian + revisi).
2. **Pembersihan Dead Exports pada `backend/src/controllers/mosController.js`:**
   - Menghapus `updateMos` dan `deleteMos` lama yang tidak lagi dipanggil `mosRoutes.js` (`mosRoutes.js` sudah menggunakan `logistikController.updateMosTransaction` & `deleteMosTransaction`).
3. **Pembersihan Import Tidak Terpakai (`frontend/src/pages/workspace/QsWorkspacePages.jsx`):**
   - Menghapus 3 import ikon yang tidak terpakai (`Building2`, `MapPin`, `Layers`).
4. **Pengamanan Template Env (`backend/.env.example`):**
   - Mengganti `backend/.env-example2` dengan `backend/.env.example` yang hanya berisi placeholder (`CHANGE_ME_*`).

---

## 4. File yang Dipertahankan

- **Seluruh `44` file source & aset aktif `frontend/`** (`App.jsx`, `main.jsx`, `index.css`, `axiosClient.js`, `AppSidebar.jsx`, `AuthLayout.jsx`, `ProjectWorkspaceLayout.jsx`, `ProjectWorkspaceContext.jsx`, `ToastProvider`, `LogoutConfirmProvider`, `ProfileModalProvider`, `MaterialAutocompleteInput`, `ProjectInfoSummaryGrid`, `PmProjectCrudPanel`, `SuperAdminPanel`, seluruh 5 halaman utama & 6 halaman workspace per role, `src/assets/Background.jpg`, `public/favicon.svg`).
- **Seluruh `29` file aktif `backend/src/` + `backend/src/utils/seedSuperAdmin.js`** (CLI seeder admin).
- **Seluruh konfigurasi Docker & env aktif:** `.env`, `backend/.env`, `.gitignore`, `backend/.dockerignore`, `frontend/.dockerignore`, `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/.oxlintrc.json`, `frontend/vite.config.js`, `frontend/index.html`.
- **Database, Migrasi & Backup:**
  - `simpro_db_backup.sql` (4,89 MB backup database valid dipertahankan utuh).
  - Seluruh migrasi `database/migrations/01_init_simpro_schema.sql` s/d `07_material_master_crud.sql` dipertahankan utuh.
  - Docker volume `simpro_mysql_data` tidak disentuh dan seluruh tabel/kolom database tetap utuh.

---

## 5. File / Struktur yang Masih Perlu Pemeriksaan (Belum Dihapus)

1. **`material_master` & 7 Endpoint `/api/fitur/materials*` (`logistikRoutes.js`, `logistikController.js`, `ensureSchema.js`, `07_material_master_crud.sql`):**
   - Tidak ada UI frontend yang memanggil `/api/fitur/materials*` setelah menu Kelola Material beralih ke tabel `mos`.
   - Sesuai Tahap 6, tidak dilakukan penghapusan tabel/kolom/migrasi. **Rekomendasi terpisah:** apabila tim memastikan tidak ada integrasi eksternal ke `material_master`, nonaktifkan sinkronisasi awal di `ensureSchema.js` dan endpoint `/materials*` pada rilis berikutnya, lalu arsipkan/backup sebelum melakukan `DROP TABLE material_master`.
2. **Tabel & View Legacy pada Database (`laporan_progress`, `material`, `penggunaan_material`, `roles`, view `material_on_site`):**
   - Tidak direferensikan oleh kode backend aktif. **Rekomendasi terpisah:** lakukan dump arsip terlebih dahulu bila hendak melakukan `DROP TABLE` / `DROP VIEW` manual di masa mendatang (`penggunaan_material` memiliki FK `ON DELETE RESTRICT` ke `material`).
3. **Duplikat Route Alias Ringan & Helper Middleware:**
   - `GET /api/mos/recap` (`mosRoutes.js`), `PUT /api/users/profile` (`userRoutes.js`), `POST /api/proyek/:id/invitation-requests` (`proyekRoutes.js`), `PATCH /api/invitations/notifications/:notifId/read` (`invitationRoutes.js`), serta export `requireRole`/`requirePosisi`/`authorizeRoles` di `authMiddleware.js` dipertahankan agar kompatibilitas API eksternal tidak terganggu.
4. **File Lain Non-Kritis:**
   - `simpro_db_backup.sql` (4,89 MB) disarankan dipindah ke storage backup di luar repositori git apabila sudah disimpan aman di tempat lain.
   - `backend/.env` dapat disatukan ke `.env` root bila pengembangan tidak lagi menjalankan `node` langsung di folder `backend/`.
   - Warning ringan `oxlint` (`feedback` state yang tidak dirender di 5 halaman yang sudah beralih ke Toast, serta ikon `Boxes` di `MobileNavigation.jsx`) dapat dirapikan terpisah.

---

## 6. Hasil Build dan Lint

- **Backend Syntax Check (`node --check` pada seluruh file `.js` di `backend/src/`):** **Lolos (`ALL BACKEND JS SYNTAX OK`, exit code 0).**
- **Mocked Integration & Contract Test (`verify_mos_crud_and_project_info.js`):** **7/7 skenario lolos** (`getProjectWorkspaceContext`, `getMosRecap`, `getMosTransactions`, single-row `updateMosTransaction`, usage-checked `deleteMosTransaction`, RBAC `entityTable: 'mos'`, kontrak UI Kelola Material & Informasi Proyek).
- **Frontend Lint (`cd frontend; npm run lint` / `oxlint`):** **0 error** (`25` warning pra-existing pada `44` file — berkurang dari `37` warning pada `54` file sebelum cleanup).
- **Frontend Production Build (`cd frontend; npm run build` / `vite build`):** **Sukses** (`3036 modules transformed`, selesai dalam `3.39s`; ukuran `dist/` lebih ramping karena hilangnya duplikat `public/Background.jpg` dan `public/foto.jpg`).

---

## 7. Hasil Pengujian Docker & Koneksi MySQL

- `docker compose up -d --build backend frontend`:
  - `simpro_mysql` (`mysql:8.0`): **Up & Healthy** (`simpro_mysql_data` volume utuh).
  - `simpro_backend`: **Build & Start sukses** di port `5000`; log mencetak:
    `SIMPRO Backend berjalan di port 5000` dan `[DB SCHEMA] Verifikasi skema SIMPRO (Role & Posisi) selesai.`
  - `simpro_frontend`: **Build & Start sukses** di port `5173` (`VITE v8.3.8 ready`).
- Pemeriksaan log container (`docker compose logs --tail=40 backend` & `frontend`): **0 error / unhandled rejection**.

---

## 8. Hasil Pengujian Fitur (Live Docker + MySQL E2E)

Pengujian otomatis langsung terhadap API & MySQL melalui container aktif (`verify_live_docker_stack.js`, dengan pembersihan data uji setelah selesai):
1. **Frontend & Proxy Vite (`http://localhost:5173` -> `/api`):** **Lolos** (HTML `#root` tersaji `200`, proxy `/api` meneruskan request ke backend).
2. **Autentikasi (`register`, `login`, `/api/auth/me`, `logout`):** **Lolos** pada MySQL aktif.
3. **Dashboard Super Admin & Role Access:** **Lolos** (`/api/superadmin/overview`, `/api/superadmin/roles`).
4. **Project Manager & CRUD Proyek:** **Lolos** (buat proyek, tambah zona bangunan, `/api/proyek/:id/workspace`).
5. **Material Masuk, Autocomplete & Kelola Material (Tabel `mos`):** **Lolos** (2 batch masuk untuk nama material sama, autocomplete `/api/fitur/mos/material-suggestions`, Edit single-row `PUT /api/fitur/mos/:id` tidak mengubah baris lain, Delete single-row `DELETE /api/fitur/mos/:id`, Rekap `GET /api/fitur/mos/recap` terupdate akurat).
6. **Laporan & Export PDF / Excel:** **Lolos** (`/api/fitur/mos/export/pdf` mengembalikan signature valid `%PDF` dan `/api/fitur/mos/export/excel` mengembalikan file XLSX valid `PK`).
7. **Progress & Revisi (QS) + RBAC Admin Proyek & Staff Proyek:** **Lolos** (`POST /api/progress`, `PUT /api/progress/:id`, `GET /api/progress/:id/revisions`, QS ditolak `403` saat mencoba edit MOS, Staff Proyek dapat baca workspace `200` dan ditolak `403` saat mencoba tulis progress, Admin Proyek dapat mengakses MOS `200`).

*(Catatan: Pengujian UI browser visual interaktif tidak dijalankan secara manual melalui headless browser; verifikasi UI dilakukan lewat `vite build`, `oxlint`, pemeriksaan serving HTML port `5173`, serta uji API live untuk seluruh endpoint yang dipanggil halaman masing-masing role.)*

---

## 9. Error yang Ditemukan dan Penyelesaiannya

| No | Error yang Ditemukan | Penyebab | Penyelesaian | Status |
|---|---|---|---|---|
| 1 | `PUT /api/fitur/mos/:id` mengembalikan `400 Format tanggal masuk tidak valid (YYYY-MM-DD)` saat payload edit tidak menyertakan `tanggal_masuk` pada MySQL live. | Driver `mysql2` mengembalikan kolom `DATE` sebagai objek JS `Date`, sehingga `String(existingTanggal).slice(0, 10)` menghasilkan `"Wed Apr 01"`. | Menambahkan helper `toIsoDateString()` di [logistikController.js](file:///e:/KULIAH/Magang/simpro-app/backend/src/controllers/logistikController.js) untuk memformat objek `Date` maupun string tanggal ke `YYYY-MM-DD` dengan aman, lalu me-rebuild container `simpro_backend` dan menguji ulang hingga lolos. | **Terselesaikan & Terverifikasi** |
| 2 | `GET http://localhost:5173/api/health` saat test script mengembalikan `401`. | Pada `backend/src/index.js` (perilaku pra-existing), `app.use('/api', authenticateToken, mosRoutes)` terpasang sebelum `app.get('/api/health', ...)`. Tidak diubah karena menjaga stabilitas urutan middleware yang ada; proxy Vite diverifikasi lewat `/api/auth/me` & auth endpoints. | Dicatat tanpa mengubah perilaku routing otentikasi yang sudah berjalan. | **Terkonfirmasi (Non-Blocking)** |
