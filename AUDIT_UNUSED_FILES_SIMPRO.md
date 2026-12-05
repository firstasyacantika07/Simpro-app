# AUDIT MENYELURUH PROJECT SIMPRO – UNUSED FILES & CODE CLEANUP

**Tanggal Audit:** 2026-12-06  
**Lokasi Proyek:** `E:\KULIAH\Magang\simpro-app`  
**Metode:** Inspeksi langsung struktur direktori, analisis dependency/import graph (`frontend/src` dari `main.jsx`, `backend/src` dari `index.js`), pemetaan endpoint Express vs pemanggilan API frontend, audit skema SQL/migrasi vs query backend, analisis `oxlint`, dan verifikasi manual per file (tanpa menghapus atau memodifikasi kode/database).

---

## 1. Ringkasan Hasil Audit

Dari total **242 file** non-`node_modules` dan non-`.git` di repositori SIMPRO (ditambah 1 direktori kosong `database/init.sql/`):
- **126 file** adalah kode sumber, aset, migrasi SQL, dan konfigurasi inti aplikasi.
- **12 file** di `frontend/dist/` adalah hasil build produksi Vite (**GENERATED**).
- **104 file** di `.agents/skills/` adalah dokumentasi/aturan tooling agent AI (tidak dieksekusi oleh runtime SIMPRO).

Dari 126 file inti tersebut, ditemukan **19 file UNUSED**, **4 file DUPLICATE**, **4 file LEGACY**, **1 file POSSIBLY UNUSED**, **22 file REQUIRED CONFIG**, dan **76 file USED**, serta beberapa fungsi/endpoint/tabel internal yang tumpang tindih atau sudah ditinggalkan akibat transisi arsitektur dari komponen lama (`Sidebar`, `SitesSection`, `MosSection`, `ProgressSection`) ke workspace berbasis role (`ProjectWorkspaceLayout` + `AppSidebar` + halaman khusus per posisi) dan peralihan CRUD material ke tabel `mos`.

### Tabel Rekap Jumlah Temuan Berdasarkan Kategori

| Kategori | Jumlah File (Inti + Build) | Tooling Non-Runtime (`.agents/skills`) | Folder Kosong | Keterangan Singkat |
|---|---:|---:|---:|---|
| **USED** | 76 | - | - | Aktif di-import dari `main.jsx` / `index.js` atau dipakai langsung di runtime |
| **UNUSED** | 19 | - | 1 (`database/init.sql/`) | Terbukti 0 referensi aktif di jalur eksekusi produksi |
| **POSSIBLY UNUSED** | 1 | - | - | Script CLI manual `seedSuperAdmin.js` |
| **DUPLICATE** | 4 | - | - | Aset/env/wrapper duplikat persis |
| **LEGACY** | 4 | - | - | Skema SQL prototype V1, migrasi `material_master`, dan file dump lama |
| **GENERATED** | 12 | - | - | Output `vite build` di `frontend/dist/` |
| **REQUIRED CONFIG** | 22 | 104 | - | Konfigurasi Docker, env utama, package, Vite/lint, dan migrasi aktif `01`–`06` |
| **Total** | **138** | **104** | **1** | **Total keseluruhan: 242 file + 1 folder kosong** |

> **Catatan Tambahan Non-File (Temuan Level Kode/Database):**
> - **2 package tidak terpakai** pada `package.json` (`bcrypt` di `backend/package.json`; seluruh `dependencies` di root `package.json`), sedangkan `jspdf` dan `jspdf-autotable` di `frontend/package.json` **masih aktif dipakai** di `ProjectManagerPages.jsx`.
> - **15 endpoint Express** tidak memiliki pemanggil frontend aktif (7 di antaranya endpoint `material_master`, selebihnya duplikasi prefix `/api/fitur/progress*` & `/api/mos/recap` atau endpoint opsional).
> - **4 tabel legacy + 1 view SQL** di `simpro_db_backup.sql` (`laporan_progress`, `material`, `penggunaan_material`, `roles`, view `material_on_site`) + **1 tabel fitur nonaktif** (`material_master`) di database.

---

## 2. Struktur Proyek yang Diperiksa

```text
E:\KULIAH\Magang\simpro-app\
├── .env                          (REQUIRED CONFIG)
├── .gitignore                    (REQUIRED CONFIG)
├── docker-compose.yml            (REQUIRED CONFIG)
├── package.json                  (UNUSED - root package sisa install manual)
├── package-lock.json             (UNUSED)
├── README.md                     (UNUSED - template default React+Vite)
├── backup_simpro.sql             (LEGACY - header dump kosong 16 baris)
├── simpro_db_backup.sql          (LEGACY - snapshot dump database 4,89 MB)
├── skills-lock.json              (REQUIRED CONFIG - metadata .agents/skills)
├── .agents/skills/               (104 file dokumentasi skill AI tooling)
├── backend/
│   ├── .dockerignore             (REQUIRED CONFIG)
│   ├── .env                      (DUPLICATE terhadap .env root)
│   ├── .env-example2             (DUPLICATE + mengandung secret hardcoded, risiko git exposure!)
│   ├── Dockerfile                (REQUIRED CONFIG)
│   ├── package.json              (REQUIRED CONFIG - memuat 1 unused dep: bcrypt)
│   ├── package-lock.json         (REQUIRED CONFIG)
│   ├── database/init.sql         (LEGACY - skema V1 ENUM)
│   └── src/
│       ├── index.js              (USED)
│       ├── config/               (4 file USED: auth, db, ensureSchema, permissionCatalog)
│       ├── controllers/          (10 file USED, dengan beberapa fungsi/endpoint legacy)
│       ├── hooks/useRealWeather.js (UNUSED - React hook tersasar di folder backend)
│       ├── middleware/           (2 file USED: authMiddleware, projectAccessMiddleware)
│       ├── routes/               (11 file USED)
│       ├── services/             (2 file USED: invitationService, tokenService)
│       └── utils/seedSuperAdmin.js (POSSIBLY UNUSED - CLI seeder manual)
├── database/
│   ├── init.sql/                 (UNUSED - folder kosong)
│   └── migrations/
│       ├── 01_init_simpro_schema.sql                  (REQUIRED CONFIG)
│       ├── 02_update_invitations_notifications_roles.sql (REQUIRED CONFIG)
│       ├── 03_role_and_posisi_separation.sql          (REQUIRED CONFIG)
│       ├── 04_token_version_and_posisi_sync.sql       (REQUIRED CONFIG)
│       ├── 05_user_soft_delete.sql                    (REQUIRED CONFIG)
│       ├── 06_project_soft_delete_and_user_profile.sql (REQUIRED CONFIG)
│       └── 07_material_master_crud.sql                (LEGACY - fitur master material dihapus)
└── frontend/
    ├── .dockerignore             (REQUIRED CONFIG)
    ├── .gitignore                (REQUIRED CONFIG)
    ├── .oxlintrc.json            (REQUIRED CONFIG)
    ├── Dockerfile                (REQUIRED CONFIG)
    ├── index.html                (REQUIRED CONFIG)
    ├── package.json              (REQUIRED CONFIG)
    ├── package-lock.json         (REQUIRED CONFIG)
    ├── vite.config.js            (REQUIRED CONFIG)
    ├── dist/                     (12 file GENERATED - hasil vite build)
    ├── public/
    │   ├── Background.jpg        (DUPLICATE persis src/assets/Background.jpg)
    │   ├── favicon.svg           (USED - index.html)
    │   ├── foto.jpg              (UNUSED - hanya dipakai SitesSection.jsx lama)
    │   ├── icons.svg             (UNUSED - template Vite)
    │   └── ytp532.jpg            (UNUSED - gambar tidak tereferensi)
    └── src/
        ├── App.jsx, main.jsx, index.css (USED)
        ├── api/axiosClient.js    (USED)
        ├── assets/               (Background.jpg USED; hero.png, react.svg, vite.svg UNUSED)
        ├── components/           (11 USED; 6 UNUSED: HeaderProfile, MosSection, ProgressSection, ProtectedRoutes, Sidebar, SitesSection, SuperAdminSidebar -> total 7 UNUSED!)
        ├── components/workspace/ (9 USED; 1 UNUSED: DynamicSidebar.jsx; 1 DUPLICATE: AdminProyekPages.jsx)
        ├── context/              (7 file USED)
        ├── pages/                (5 file USED)
        ├── pages/workspace/      (6 file USED)
        └── utils/                (formatters.js & roleRouting.js USED; rbac.jsx UNUSED)
```

---

## 3. Daftar File yang Digunakan (`USED` — 76 File)

### Backend (`30` file)
- Entry: `backend/src/index.js`
- Config: `backend/src/config/auth.js`, `db.js`, `ensureSchema.js`, `permissionCatalog.js`
- Middleware: `backend/src/middleware/authMiddleware.js`, `projectAccessMiddleware.js`
- Routes: `backend/src/routes/authRoutes.js`, `fiturRoutes.js`, `invitationRoutes.js`, `logistikRoutes.js`, `mosExportRoutes.js`, `mosRoutes.js`, `progressRoutes.js`, `proyekRoutes.js`, `superAdminRoleRoutes.js`, `superAdminRoutes.js`, `userRoutes.js`
- Controllers: `backend/src/controllers/authController.js`, `fiturController.js`, `invitationController.js`, `logistikController.js`, `mosController.js`, `mosExportController.js`, `progressController.js`, `proyekController.js`, `superAdminController.js`, `userController.js`
- Services: `backend/src/services/invitationService.js`, `tokenService.js`

### Frontend (`46` file)
- Core & API: `frontend/src/main.jsx`, `frontend/src/App.jsx`, `frontend/src/index.css`, `frontend/src/api/axiosClient.js`
- Assets: `frontend/public/favicon.svg`, `frontend/src/assets/Background.jpg`
- Components Global (`11`): `AccessDeniedPage.jsx`, `AppSidebar.jsx`, `AuthLayout.jsx`, `InvitationModal.jsx`, `LogoutConfirmModal.jsx`, `MaterialAutocompleteInput.jsx`, `ProfileEditModal.jsx`, `SuperAdminPanel.jsx`, `ToastContainer.jsx`, `UserAutocompleteInput.jsx`, `UserFormModal.jsx`
- Components Workspace (`9`): `MobileNavigation.jsx`, `PermissionGuard.jsx`, `PmProjectCrudPanel.jsx`, `ProjectAccessGuard.jsx`, `ProjectHeader.jsx`, `ProjectIdentityCard.jsx`, `ProjectInfoSummaryGrid.jsx`, `ProjectWorkspaceLayout.jsx`, `RoleBadge.jsx`
- Context & Provider (`7`): `logoutConfirmContext.js`, `LogoutConfirmProvider.jsx`, `profileModalContext.js`, `ProfileModalProvider.jsx`, `ProjectWorkspaceContext.jsx`, `toastContext.js`, `ToastProvider.jsx`
- Pages (`5`): `GlobalPortalPage.jsx`, `Login.jsx`, `PositionDashboardPage.jsx`, `Register.jsx`, `WaitingInvitationPage.jsx`
- Workspace Pages (`6`): `AdminProyekPages.jsx`, `LogistikWorkspacePages.jsx`, `ProjectManagerPages.jsx`, `QsWorkspacePages.jsx`, `StaffProyekPages.jsx`, `WorkspaceOverviewRouter.jsx`
- Utilities (`2`): `formatters.js`, `roleRouting.js`

---

## 4. Daftar File yang Tidak Digunakan (`UNUSED` — 19 File + 1 Folder Kosong)

Setiap item di bawah terverifikasi memiliki **0 referensi aktif** dari entry point `frontend/src/main.jsx` dan `backend/src/index.js`:

1. **`backend/src/hooks/useRealWeather.js`**
   - **Path lengkap:** `e:\KULIAH\Magang\simpro-app\backend\src\hooks\useRealWeather.js` | **Jenis:** JS/React Hook (120 baris)
   - **Fungsi:** React custom hook cuaca Open-Meteo (`useState`, `useEffect`, `useCallback` dari `'react'`).
   - **Alasan tidak digunakan:** Salah penempatan di folder `backend/src/hooks/`; backend adalah Node/Express tanpa React, dan tidak di-import di frontend maupun backend.
   - **Hasil penelusuran:** 0 referensi pada `backend/src` dan `frontend/src`.
   - **Modul terkait:** Tidak ada (`backend/package.json` tidak menginstal `react`).
   - **Risiko jika dihapus:** Tidak ada (aman dihapus; atau pindahkan ke `frontend/src/hooks/` jika fitur cuaca ingin diaktifkan).
   - **Rekomendasi:** Hapus dari `backend/src/hooks/`.

2. **`frontend/src/components/ProtectedRoutes.jsx`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\src\components\ProtectedRoutes.jsx` | **Jenis:** Komponen React (25 baris)
   - **Fungsi:** Guard route lama berbasis `localStorage.getItem('token')`.
   - **Alasan tidak digunakan:** Digantikan oleh `AuthAndRoleGuard` di `frontend/src/App.jsx` yang memverifikasi sesi ke backend `/api/auth/me` dan `/api/auth/refresh`.
   - **Hasil penelusuran:** 0 importer di `frontend/src`.
   - **Modul terkait:** `App.jsx` (`AuthAndRoleGuard`).
   - **Risiko jika dihapus:** Tidak ada.
   - **Rekomendasi:** Hapus.

3. **`frontend/src/components/HeaderProfile.jsx`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\src\components\HeaderProfile.jsx` | **Jenis:** Komponen React (244 baris)
   - **Fungsi:** Header dropdown profil lama dengan hardcode URL `http://localhost:5000/api/auth/profile`.
   - **Alasan tidak digunakan:** Digantikan oleh `ProjectHeader.jsx`, `AppSidebar.jsx`, dan `ProfileEditModal.jsx` + `ProfileModalProvider.jsx`.
   - **Hasil penelusuran:** 0 importer di `frontend/src`.
   - **Modul terkait:** `ProjectHeader.jsx`, `ProfileEditModal.jsx`.
   - **Risiko jika dihapus:** Tidak ada.
   - **Rekomendasi:** Hapus (juga menghilangkan hardcode `http://localhost:5000`).

4. **`frontend/src/components/Sidebar.jsx`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\src\components\Sidebar.jsx` | **Jenis:** Komponen React (151 baris)
   - **Fungsi:** Sidebar statis generasi pertama (overview, sites, mos, progress, laporan).
   - **Alasan tidak digunakan:** Digantikan oleh `AppSidebar.jsx` (komponen sidebar terpadu).
   - **Hasil penelusuran:** 0 importer di `frontend/src`.
   - **Modul terkait:** `AppSidebar.jsx`.
   - **Risiko jika dihapus:** Tidak ada.
   - **Rekomendasi:** Hapus.

5. **`frontend/src/components/SuperAdminSidebar.jsx`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\src\components\SuperAdminSidebar.jsx` | **Jenis:** Komponen React (177 baris)
   - **Fungsi:** Sidebar khusus Super Admin generasi sebelumnya.
   - **Alasan tidak digunakan:** `SuperAdminPanel.jsx` baris 41 & 687 sudah beralih menggunakan `<AppSidebar mode="superadmin" />`.
   - **Hasil penelusuran:** 0 importer di `frontend/src`.
   - **Modul terkait:** `SuperAdminPanel.jsx`, `AppSidebar.jsx`.
   - **Risiko jika dihapus:** Tidak ada.
   - **Rekomendasi:** Hapus.

6. **`frontend/src/components/workspace/DynamicSidebar.jsx`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\src\components\workspace\DynamicSidebar.jsx` | **Jenis:** Komponen React (135 baris)
   - **Fungsi:** Sidebar dinamis workspace sebelum digabung ke `AppSidebar.jsx`.
   - **Alasan tidak digunakan:** `ProjectWorkspaceLayout.jsx` baris 5 & 48 sudah menggunakan `<AppSidebar mode="workspace" />`.
   - **Hasil penelusuran:** 0 importer di `frontend/src`.
   - **Modul terkait:** `ProjectWorkspaceLayout.jsx`, `AppSidebar.jsx`.
   - **Risiko jika dihapus:** Tidak ada.
   - **Rekomendasi:** Hapus.

7. **`frontend/src/components/MosSection.jsx`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\src\components\MosSection.jsx` | **Jenis:** Komponen React (50,6 KB)
   - **Fungsi:** Modul UI MOS monolith generasi lama (berisi 1 warning `CheckCircle2` tidak terpakai).
   - **Alasan tidak digunakan:** Digantikan oleh halaman workspace per role (`LogistikWorkspacePages.jsx`, `AdminProyekPages.jsx`, `ProjectManagerPages.jsx`, `StaffProyekPages.jsx`).
   - **Hasil penelusuran:** 0 importer di `frontend/src`.
   - **Modul terkait:** `utils/rbac.jsx`.
   - **Risiko jika dihapus:** Tidak ada.
   - **Rekomendasi:** Hapus.

8. **`frontend/src/components/ProgressSection.jsx`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\src\components\ProgressSection.jsx` | **Jenis:** Komponen React (76 KB)
   - **Fungsi:** Modul UI Progress Harian & Mingguan generasi lama.
   - **Alasan tidak digunakan:** Digantikan oleh `QsWorkspacePages.jsx`, `ProjectManagerPages.jsx`, dan `StaffProyekPages.jsx`.
   - **Hasil penelusuran:** 0 importer di `frontend/src`.
   - **Modul terkait:** `utils/rbac.jsx`.
   - **Risiko jika dihapus:** Tidak ada.
   - **Rekomendasi:** Hapus.

9. **`frontend/src/components/SitesSection.jsx`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\src\components\SitesSection.jsx` | **Jenis:** Komponen React (54,9 KB)
   - **Fungsi:** Modul UI daftar proyek & zona bangunan generasi lama.
   - **Alasan tidak digunakan:** Digantikan oleh `GlobalPortalPage.jsx`, `PmProjectCrudPanel.jsx`, dan `ProjectManagerPages.jsx`.
   - **Hasil penelusuran:** 0 importer di `frontend/src`. Satu-satunya pemakai `/foto.jpg`.
   - **Modul terkait:** `frontend/public/foto.jpg`.
   - **Risiko jika dihapus:** Tidak ada.
   - **Rekomendasi:** Hapus.

10. **`frontend/src/utils/rbac.jsx`**
    - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\src\utils\rbac.jsx` | **Jenis:** Utility JS (95 baris)
    - **Fungsi:** Helper RBAC lama (`getUser`, `isSuperAdmin`, `canEditMOS`, `canEditProgress`, `isProjectManagerRole`, `canManageProject`).
    - **Alasan tidak digunakan:** Hanya di-import oleh `MosSection.jsx` dan `ProgressSection.jsx` (keduanya sudah UNUSED). Halaman workspace aktif memakai `ProjectWorkspaceContext` (`hasPermission`, `roleKey`) dan `utils/roleRouting.js`.
    - **Hasil penelusuran:** 0 referensi dari file aktif.
    - **Modul terkait:** `MosSection.jsx`, `ProgressSection.jsx`.
    - **Risiko jika dihapus:** Tidak ada jika dihapus bersamaan atau setelah `MosSection.jsx` & `ProgressSection.jsx`.
    - **Rekomendasi:** Hapus setelah `MosSection.jsx` & `ProgressSection.jsx` dihapus.

11. **`frontend/public/foto.jpg`**
    - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\public\foto.jpg` | **Jenis:** Aset gambar (2,36 MB)
    - **Fungsi:** Ilustrasi bangunan untuk komponen lama `SitesSection.jsx`.
    - **Alasan tidak digunakan:** Hanya direferensikan di `SitesSection.jsx` (UNUSED); ikut ter-copy ke `frontend/dist/` setiap kali `vite build`.
    - **Hasil penelusuran:** 0 referensi di file aktif.
    - **Risiko jika dihapus:** Tidak ada (menghemat ~2,36 MB ukuran bundle/static).
    - **Rekomendasi:** Hapus.

12. **`frontend/public/ytp532.jpg`**
    - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\public\ytp532.jpg` | **Jenis:** Aset gambar (391 KB)
    - **Fungsi:** Gambar statis tidak terpakai.
    - **Alasan tidak digunakan:** Tidak direferensikan di file mana pun.
    - **Hasil penelusuran:** 0 kemunculan di seluruh kode sumber.
    - **Risiko jika dihapus:** Tidak ada.
    - **Rekomendasi:** Hapus.

13. **`frontend/public/icons.svg`**
    - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\public\icons.svg` | **Jenis:** Aset SVG (5 KB)
    - **Fungsi:** Sprite ikon bawaan template Vite.
    - **Alasan tidak digunakan:** Aplikasi menggunakan `lucide-react`.
    - **Hasil penelusuran:** 0 kemunculan di `index.html` maupun `frontend/src`.
    - **Risiko jika dihapus:** Tidak ada.
    - **Rekomendasi:** Hapus.

14–16. **`frontend/src/assets/hero.png`** (13 KB), **`frontend/src/assets/react.svg`** (4,1 KB), **`frontend/src/assets/vite.svg`** (8,7 KB)
    - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\src\assets\{hero.png,react.svg,vite.svg}` | **Jenis:** Aset gambar/SVG template Vite
    - **Fungsi:** Aset starter template Vite/React.
    - **Alasan tidak digunakan:** Tidak pernah di-import di `frontend/src`.
    - **Hasil penelusuran:** 0 kemunculan di seluruh file.
    - **Risiko jika dihapus:** Tidak ada.
    - **Rekomendasi:** Hapus ketiga file ini.

17–18. **`package.json`** (root) & **`package-lock.json`** (root)
    - **Path:** `e:\KULIAH\Magang\simpro-app\package.json` (133 B) & `package-lock.json` (107 KB) | **Jenis:** Manifest npm root
    - **Fungsi:** Hanya berisi 4 dependencies (`exceljs`, `jspdf`, `jspdf-autotable`, `pdfkit`) tanpa `scripts`, `main`, maupun workspace config.
    - **Alasan tidak digunakan:** Container Docker dan npm run berjalan terpisah di `./backend` dan `./frontend`, yang masing-masing sudah memiliki `package.json` dan `package-lock.json` lengkap.
    - **Hasil penelusuran:** Tidak dirujuk oleh `docker-compose.yml`, `backend/Dockerfile`, maupun `frontend/Dockerfile`.
    - **Risiko jika dihapus:** Tidak ada pada aplikasi SIMPRO; tetap cek apakah ada folder root `node_modules/` yang ikut tidak terpakai.
    - **Rekomendasi:** Hapus `package.json` & `package-lock.json` di root (serta `node_modules/` root bila ada).

19. **`README.md`** (root)
    - **Path:** `e:\KULIAH\Magang\simpro-app\README.md` (1 KB) | **Jenis:** Dokumentasi
    - **Fungsi:** Berisi teks boilerplate `"# React + Vite"` bawaan template frontend.
    - **Alasan tidak digunakan:** Tidak merepresentasikan proyek full-stack SIMPRO (tidak menjelaskan Docker, backend, env, atau migrasi DB).
    - **Risiko jika dihapus:** Tidak ada.
    - **Rekomendasi:** Ganti dengan dokumentasi SIMPRO yang akurat atau hapus jika tidak diperlukan.

20. **Folder Kosong `database/init.sql/`**
    - **Path:** `e:\KULIAH\Magang\simpro-app\database\init.sql` | **Jenis:** Direktori kosong (bukan file `.sql`!)
    - **Fungsi:** Kosong tanpa file di dalamnya.
    - **Alasan tidak digunakan:** `docker-compose.yml` hanya mem-mount `./database/migrations:/docker-entrypoint-initdb.d`.
    - **Risiko jika dihapus:** Tidak ada.
    - **Rekomendasi:** Hapus direktori kosong `database/init.sql/`.

---

## 5. Daftar File yang Kemungkinan Tidak Digunakan (`POSSIBLY UNUSED` — 1 File)

1. **`backend/src/utils/seedSuperAdmin.js`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\backend\src\utils\seedSuperAdmin.js` | **Jenis:** Script Utility Node (1,6 KB)
   - **Fungsi:** CLI script manual untuk membuat/memastikan akun awal Super Admin di tabel `users`.
   - **Alasan diklasifikasikan POSSIBLY UNUSED:** Tidak di-import oleh `backend/src/index.js` maupun controller mana pun, namun dirancang untuk dijalankan manual via CLI (`node src/utils/seedSuperAdmin.js`) saat provisioning lingkungan baru.
   - **Hasil penelusuran:** 0 `require` di `backend/src`.
   - **Modul terkait:** `db.js`, tabel `users`, library `bcryptjs`.
   - **Risiko jika dihapus:** Sedang — instalasi server/database baru tanpa backup dump kehilangan cara cepat membuat akun Super Admin awal.
   - **Rekomendasi:** Pertahankan sebagai script administratif atau dokumentasikan di README/package.json `"seed:superadmin"`.

---

## 6. Daftar File Duplikat (`DUPLICATE` — 4 File)

1. **`frontend/public/Background.jpg`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\public\Background.jpg` | **Jenis:** Aset gambar (3.073.926 byte)
   - **Fungsi:** Gambar latar halaman autentikasi.
   - **Alasan duplikat:** Ukuran byte identik persis dengan `frontend/src/assets/Background.jpg`. `AuthLayout.jsx` baris 3 meng-import `../assets/Background.jpg` (sehingga Vite mem-bundle versi hashed `dist/assets/Background-B5zIwQfw.jpg`), sementara versi `public/Background.jpg` ikut disalin mentah ke `dist/Background.jpg` sehingga ukuran `dist/` membengkak dua kali (~6,15 MB hanya untuk 1 gambar!).
   - **Hasil penelusuran:** 0 referensi ke `/Background.jpg` di seluruh codebase.
   - **Risiko jika dihapus:** Tidak ada (selama `src/assets/Background.jpg` dipertahankan).
   - **Rekomendasi:** Hapus `frontend/public/Background.jpg`.

2. **`frontend/src/components/workspace/AdminProyekPages.jsx`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\frontend\src\components\workspace\AdminProyekPages.jsx` | **Jenis:** Wrapper re-export (66 byte, 1 baris)
   - **Fungsi:** Hanya berisi `export { default } from '../../pages/workspace/AdminProyekPages';`.
   - **Alasan duplikat:** `WorkspaceOverviewRouter.jsx` baris 3 meng-import langsung `./AdminProyekPages` dari folder `pages/workspace/`. Tidak ada komponen workspace lain (`PM`, `QS`, `Logistik`, `Staff`) yang diletakkan di `components/workspace/`.
   - **Hasil penelusuran:** 0 importer.
   - **Risiko jika dihapus:** Tidak ada.
   - **Rekomendasi:** Hapus.

3. **`backend/.env`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\backend\.env` | **Jenis:** Environment config
   - **Fungsi:** Berisi 21 key yang sama persis namanya dengan `.env` di root proyek.
   - **Alasan duplikat:** `docker-compose.yml` memuat `.env` dari root (`env_file: - .env`), namun jika developer menjalankan `npm run dev` secara lokal langsung di direktori `backend/`, `dotenv.config()` membaca `backend/.env`.
   - **Risiko jika dihapus:** Rendah–Sedang (jika developer terbiasa menjalankan backend non-Docker tanpa menyalin `.env`).
   - **Rekomendasi:** Pertahankan hanya jika dipakai saat dev lokal non-Docker, atau konsolidasikan dengan `dotenv.config({ path: '../.env' })` sebelum menghapus.

4. **`backend/.env-example2`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\backend\.env-example2` | **Jenis:** File contoh environment (21 baris)
   - **Fungsi:** Contoh template environment backend.
   - **Alasan duplikat & temuan keamanan:** Berisi nilai credential & string hex `JWT_SECRET` / `JWT_REFRESH_SECRET` yang tampak seperti kunci asli, dan **tidak ter-ignore** oleh `.gitignore` (`.gitignore` hanya mengabaikan `.env` dan `.env.*`, bukan `.env-example2`) maupun `backend/.dockerignore` (hanya mengabaikan `.env`)!
   - **Risiko jika dihapus:** Tidak ada (disarankan ganti dengan `.env.example` berisi placeholder tanpa secret nyata).
   - **Rekomendasi:** Hapus segera atau bersihkan nilai rahasianya dan ubah nama menjadi `.env.example`.

---

## 7. Daftar File Legacy (`LEGACY` — 4 File)

1. **`backend/database/init.sql`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\backend\database\init.sql` | **Jenis:** SQL Schema V1 (51 baris)
   - **Fungsi:** Skema awal SIMPRO (memakai `users.posisi ENUM(...)`, `material_on_site`, `laporan_progress`).
   - **Alasan legacy:** Sudah sepenuhnya digantikan oleh `database/migrations/01_init_simpro_schema.sql` s/d `06` dan `ensureSchema.js`. Tidak di-mount di `docker-compose.yml`.
   - **Risiko jika dihapus:** Rendah (tidak digunakan oleh Docker maupun aplikasi).
   - **Rekomendasi:** Hapus atau arsipkan di luar direktori proyek aktif.

2. **`database/migrations/07_material_master_crud.sql`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\database\migrations\07_material_master_crud.sql` | **Jenis:** SQL Migration (68 baris)
   - **Fungsi:** Menambah kolom `keterangan`, `is_active`, `deleted_at`, `updated_at` pada tabel `material_master`.
   - **Alasan legacy:** Fitur CRUD Master Material Proyek dan menu Kelola Material Master telah dihentikan/dihapus dari frontend; seluruh pengelolaan material kini langsung memakai tabel `mos`. Catatan: file ini berada di folder `./database/migrations/` yang di-mount ke `/docker-entrypoint-initdb.d` di MySQL Docker (`docker-compose.yml`).
   - **Risiko jika dihapus:** Rendah jika skema `material_master` tidak lagi dipakai, namun jika database baru masih diinisialisasi ulang dengan data historis `material_master`, `ensureSchema.js` baris 241–260 juga sudah menyertakan `ALTER TABLE` yang sama secara idempoten.
   - **Rekomendasi:** Evaluasi bersama penghapusan kode endpoint `/api/fitur/materials*` sebelum menghapus migrasi `07`.

3. **`backup_simpro.sql`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\backup_simpro.sql` | **Jenis:** SQL Dump (1.606 byte, 16 baris)
   - **Fungsi:** Header dump `mysqldump` yang terpotong/kosong tanpa isi tabel maupun data.
   - **Alasan legacy:** File dump gagal/kosong.
   - **Risiko jika dihapus:** Tidak ada.
   - **Rekomendasi:** Hapus.

4. **`simpro_db_backup.sql`**
   - **Path:** `e:\KULIAH\Magang\simpro-app\simpro_db_backup.sql` | **Jenis:** SQL Backup (4,89 MB, 723 baris)
   - **Fungsi:** Snapshot dump database MySQL 8 berisi skema campuran (tabel aktif + tabel legacy) dan data contoh/lama (termasuk base64 foto progress).
   - **Alasan legacy:** Tidak direferensikan di `docker-compose.yml` maupun kode runtime, berada di root repo (memperbesar repo ~4,9 MB).
   - **Risiko jika dihapus:** Sedang jika tim masih memakainya sebagai cadangan/seed data manual.
   - **Rekomendasi:** Pindahkan ke lokasi backup di luar repo git (cloud/storage tim), jangan langsung dihapus sebelum dikonfirmasi tidak diperlukan untuk restore.

---

## 8. Audit Frontend React

- **Components (`29` file total: `20` USED, `8` UNUSED, `1` DUPLICATE):** `11` komponen global + `9` komponen workspace aktif terpakai; **8 komponen** tidak terpakai (`HeaderProfile.jsx`, `MosSection.jsx`, `ProgressSection.jsx`, `ProtectedRoutes.jsx`, `Sidebar.jsx`, `SuperAdminSidebar.jsx`, `SitesSection.jsx`, dan `workspace/DynamicSidebar.jsx`), plus 1 wrapper duplikat (`workspace/AdminProyekPages.jsx`).
- **Pages (`11` file):** Seluruh **11 halaman** (`Login`, `Register`, `GlobalPortalPage`, `WaitingInvitationPage`, `PositionDashboardPage`, `WorkspaceOverviewRouter`, `ProjectManagerPages`, `AdminProyekPages`, `QsWorkspacePages`, `LogistikWorkspacePages`, `StaffProyekPages`) terdaftar dan dapat diakses melalui `App.jsx` dan `WorkspaceOverviewRouter.jsx`.
- **Context & Hooks (`7` file):** Seluruh 7 file context/provider (`ToastProvider` + `toastContext`, `LogoutConfirmProvider` + `logoutConfirmContext`, `ProfileModalProvider` + `profileModalContext`, `ProjectWorkspaceContext`) **aktif dipakai** di `App.jsx` dan halaman terkait.
- **Utilities (`3` file):**
  - `utils/formatters.js` & `utils/roleRouting.js`: **USED**. Catatan minor: `SYSTEM_ROLES` di `roleRouting.js` hanya diekspor sebagai konstanta yang belum di-import file lain.
  - `utils/rbac.jsx`: **UNUSED** (hanya dipakai `MosSection.jsx` & `ProgressSection.jsx` yang sudah usang).
- **Assets & CSS:**
  - Aktif: `public/favicon.svg`, `src/assets/Background.jpg`, `src/index.css` (kelas `.simpro-modal-enter` dipakai `LogoutConfirmModal` & `ProfileEditModal`; `.simpro-toast-enter` dipakai `ToastContainer`; `@import "tailwindcss"` dipakai global).
  - Tidak terpakai / Duplikat: `public/Background.jpg` (duplikat `src/assets/Background.jpg`), `public/foto.jpg`, `public/ytp532.jpg`, `public/icons.svg`, `src/assets/hero.png`, `src/assets/react.svg`, `src/assets/vite.svg`.
- **Temuan Oxlint (`no-unused-vars`, 0 error, 11 warning variabel/import tidak terpakai):**
  - `AdminProyekPages.jsx:55` -> state `feedback` (`setFeedback` masih dipakai, nilai `feedback` tidak dirender)
  - `QsWorkspacePages.jsx:18–20,70` -> import ikon `Building2`, `MapPin`, `Layers` & variabel `feedback` tidak terpakai
  - `ProjectManagerPages.jsx:66`, `SuperAdminPanel.jsx:109`, `LogistikWorkspacePages.jsx:110` -> variabel `feedback` tidak dirender (notifikasi sudah beralih ke Toast global)
  - `MosSection.jsx:15` & `ProgressSection.jsx:84,798` -> pada file komponen yang sudah UNUSED.
- **Catatan Minor UI:** `MobileNavigation.jsx` tidak menyertakan ikon `Boxes` di `ICON_MAP`, sehingga menu `Kelola Material` untuk Logistik di navigasi mobile fallback ke `LayoutDashboard`.

---

## 9. Audit Backend Node.js dan Express

- **Routes (`11` file) & Mounting (`backend/src/index.js`):** Total terdapat **91 definisi route** di seluruh router backend, semuanya terpasang di `index.js`. Namun ditemukan **duplikasi/shadowing dan endpoint yatim (0 pemanggil frontend):**
  1. **Duplikasi Mount `progressRoutes.js` (`index.js` baris 65 & 68):**
     - `app.use('/api/fitur', authenticateToken, progressRoutes)` mendaftarkan `/api/fitur/progress*` tepat sebelum `fiturRoutes` (baris 66)! Akibatnya `GET /api/fitur/progress` dan `POST /api/fitur/progress` di `fiturRoutes.js` **tertimpa (shadowed)** oleh `progressRoutes.js`, sedangkan `PUT /api/fitur/progress/:id`, `DELETE /api/fitur/progress/:id`, dan `GET /api/fitur/progress/:id/revisions` tidak pernah dipanggil frontend (frontend QS memanggil `/api/progress*` via baris 68).
  2. **Duplikasi Endpoint MOS & Profil & Undangan:**
     - `GET /api/mos/recap` (`mosRoutes.js`) duplikat dengan `GET /api/fitur/mos/recap` (`logistikRoutes.js`) dan tidak dipakai frontend.
     - `PUT /api/users/profile` (`userRoutes.js`) duplikat dengan `PUT /api/auth/profile` (`authRoutes.js`) dan tidak dipakai frontend.
     - `GET /api/proyek/invitations/mine` (`proyekRoutes.js`) & `POST /api/proyek/:id/invitation-requests` (`proyekRoutes.js` — alias `requestProjectInvitation` yang sama dengan `POST /api/proyek/:id/invite`) tidak dipanggil frontend.
     - `PATCH /api/invitations/notifications/:notifId/read` (`invitationRoutes.js`): belum dipanggil frontend (frontend memakai `read-all`).
  3. **Endpoint `material_master` yang Ditinggalkan (7 Endpoint di `logistikRoutes.js`):**
     - `GET /api/fitur/materials`, `GET /api/fitur/materials/search`, `POST /api/fitur/materials`, `POST /api/fitur/materials/quick-add`, `PUT /api/fitur/materials/:id`, `DELETE /api/fitur/materials/:id`, `PATCH /api/fitur/materials/:id/restore` — semuanya **0 pemanggil** setelah UI beralih ke tabel `mos`.
- **Controllers, Middleware & Services:**
  - `fiturController.js`: `listProgress` dan `createProgress` tidak pernah tercapai karena shadowed oleh `progressRoutes.js`; `createMos` di `fiturController.js` hanya dipakai `POST /api/fitur/mos` (sementara UI Logistik memakai `POST /api/fitur/mos/incoming-batch` dan Admin Proyek memakai `POST /api/mos`).
  - `mosController.js`: `updateMos` dan `deleteMos` masih diekspor namun tidak lagi dipanggil oleh `mosRoutes.js` (sudah diarahkan ke `logistikController.updateMosTransaction` & `deleteMosTransaction`).
  - `logistikController.js`: 5 fungsi controller `material_master` (`listMaterialMaster`, `createMaterialQuick`, `updateMaterialMaster`, `deleteMaterialMaster`, `restoreMaterialMaster`) dan helper `countMosUsageForMaterial` hanya melayani 7 endpoint `/materials*` yang sudah tidak terpakai frontend.
  - `authMiddleware.js`: `requireRole`, `requirePosisi`, dan `authorizeRoles` diekspor tetapi tidak dipakai di route mana pun (otorisasi rute kini ditangani `requireSuperAdmin` dan `requireProjectAccess`).
  - `authRoutes.js`: baris 12 `router.get('/profile', authController.getProfile)` tidak menyertakan middleware `authenticateToken` seperti `/me`, namun `getProfile` memverifikasi token secara manual di dalam controller.

---

## 10. Audit Database

- **Sumber Skema Aktif:** `database/migrations/01_init_simpro_schema.sql` s/d `06_project_soft_delete_and_user_profile.sql` + `backend/src/config/ensureSchema.js`.
- **Tabel Aktif & Terbukti Digunakan Backend (`16` tabel):**
  - `users`, `proyek`, `proyek_bangunan`, `project_roles`, `role_permissions`, `project_members`, `proyek_anggota`, `project_invitations`, `notifications`, `suppliers`, `mos`, `progress_harian`, `progress_revisions`, `refresh_tokens`, `activity_logs`, `site_contents`.
  - *Catatan relasi historis:* `proyek_anggota` masih dipertahankan sebagai fallback kompatibilitas di `authController`, `projectAccessMiddleware`, `proyekController`, `logistikController`, `userController`, `superAdminController`, dan `invitationService` — **WAJIB DIPERTAHANKAN** agar data anggota lama tidak hilang.
- **Tabel / View Legacy & Tidak Terpakai di Backend:**
  1. `laporan_progress` (ada di `simpro_db_backup.sql:59` & `backend/database/init.sql:40`): **0 referensi** di kode backend; digantikan `progress_harian`.
  2. `material` (ada di `simpro_db_backup.sql:93`): **0 referensi** di kode backend; direferensikan oleh FK `penggunaan_material_ibfk_2` (`ON DELETE RESTRICT`).
  3. `penggunaan_material` (ada di `simpro_db_backup.sql:213`): **0 referensi** di kode backend; memiliki FK ke `proyek` dan `material` (0 baris data pada backup).
  4. `roles` (ada di `simpro_db_backup.sql:582`): **0 referensi** di kode backend; digantikan `project_roles`.
  5. VIEW `material_on_site` (ada di `simpro_db_backup.sql:709`): **0 referensi** di kode backend; hanya view SELECT dari `mos` (asalnya bentrok/pengganti tabel V1 `material_on_site` di `backend/database/init.sql`).
  6. `material_master` (ada di `01_init_simpro_schema.sql`, `07_material_master_crud.sql`, `ensureSchema.js`, `logistikController.js`): fitur UI sudah dihapus; hanya masih disinkronisasi otomatis saat startup oleh `ensureSchema.js` baris 262–288 dan dilayani endpoint `/api/fitur/materials*` yang sudah tidak dipanggil frontend.
- **Stored Procedure & Trigger:** Tidak ditemukan stored procedure, function, maupun trigger pada seluruh file `.sql` migrasi maupun `simpro_db_backup.sql`.

---

## 11. Audit Sistem Role dan Permission

Audit pada `permissionCatalog.js`, `projectAccessMiddleware.js`, `ProjectWorkspaceContext.jsx`, `WorkspaceOverviewRouter.jsx`, dan `App.jsx` mencakup keenam peran:
1. **Super Admin (`super_admin`)**: Dashboard `/super-admin/dashboard` (`SuperAdminPanel`), juga dapat membuka `/portal` & `/projects/:projectId/*` sebagai inspeksi/bypass penuh. Semua endpoint `/api/superadmin/*` terlindungi `authenticateToken + requireSuperAdmin`.
2. **Project Manager (`project_manager`)**: Dashboard `/project-manager/dashboard` + workspace `overview`, `project-info`, `members`, `progress`, `mos`, `reports` (`ProjectManagerPages`). Semua aksi tulis dilindungi `project.manage`, `building.manage`, `member.invite`.
3. **Admin Proyek (`admin_proyek`)**: Dashboard `/admin-proyek/dashboard` + workspace `overview`, `project-info` (sudah menggunakan `ProjectInfoSummaryGrid`), `mos` (`MOS Management`), `reports` (`Material Report` -> `AdminProyekPages`). Hak akses `mos.manage` & `mos.export` aktif.
4. **QS (`qs`)**: Dashboard `/qs/dashboard` + workspace `overview`, `progress-input`, `progress-history`, `project-info` (`QsWorkspacePages`). Hak akses `progress.create`, `progress.view`, `progress.export` aktif; akses tulis MOS ditolak `403` oleh `requireProjectAccess`.
5. **Logistik (`logistik`)**: Dashboard `/logistik/dashboard` + workspace `overview`, `material-in` (`Material Masuk`), `materials` (`Kelola Material` berbasis `mos`), `mos-history` (`Riwayat & Rekap MOS`), `project-info` (`LogistikWorkspacePages`). Hak akses `mos.manage`, `mos.view`, `mos.export` aktif.
6. **Staff Proyek (`staff_proyek`)**: Dashboard `/staff-proyek/dashboard` + workspace `overview` (diarahkan ke `documentation`), `project-info`, `documentation`, `activities`, `mos-readonly` (kondisional `permissions['mos.view']`) (`StaffProyekPages`). Semua aksi tulis MOS/Progress tetap diblokir backend (`403`).
- **Temuan Permission & Menu:**
  - Tidak ada menu mati pada `ROLE_NAV_ITEMS` di `ProjectWorkspaceContext.jsx`; seluruh path sidebar (`overview`, `project-info`, `members`, `progress`, `mos`, `reports`, `progress-input`, `progress-history`, `material-in`, `materials`, `mos-history`, `documentation`, `activities`, `mos-readonly`) memiliki rute valid di `App.jsx`.
  - 10 key pada `PERMISSION_CATALOG` (`project.manage`, `building.manage`, `member.invite`, `progress.view`, `progress.create`, `progress.export`, `mos.view`, `mos.manage`, `mos.export`, `analytics.view`) semuanya dipakai secara aktif di middleware backend dan/atau UI workspace.

---

## 12. Audit Dependency dan Package

| Lokasi `package.json` | Package | Status | Bukti Penelusuran |
|---|---|---|---|
| **Root `package.json`** | `exceljs`, `jspdf`, `jspdf-autotable`, `pdfkit` | **UNUSED (Duplikat Root)** | Tidak ada kode aplikasi di root; `backend/` dan `frontend/` mengelola package masing-masing. |
| **`backend/package.json`** | `bcrypt` (`^6.0.0`) | **UNUSED** | 0 pemanggilan `require('bcrypt')`; seluruh backend memakai `bcryptjs` (`^3.0.3`). Menghapus `bcrypt` juga menghilangkan dependency native C++ saat `npm install` di Docker. |
| **`backend/package.json`** | `bcryptjs`, `cookie-parser`, `cors`, `dotenv`, `exceljs`, `express`, `jsonwebtoken`, `mysql2`, `nodemailer`, `pdfkit`, `nodemon` (dev) | **USED** | Semuanya aktif dipakai di `backend/src/` atau `npm run dev` di `backend/Dockerfile`. |
| **`frontend/package.json`** | `axios`, `jspdf`, `jspdf-autotable`, `lucide-react`, `react`, `react-dom`, `react-router-dom`, `recharts` + devDeps (`tailwindcss`, `@tailwindcss/vite`, `@vitejs/plugin-react`, `oxlint`, `vite`, `@types/react*`) | **USED** | Verifikasi manual membuktikan `jspdf` & `jspdf-autotable` masih aktif dipakai oleh `ProjectManagerPages.jsx` (`handleExportProgressPdf`). `@types/react*` membantu IDE/tooling meski proyek JSX. |

---

## 13. Audit Docker dan Environment

- **`docker-compose.yml`**: Konfigurasi 3 service (`mysql:8.0`, `backend`, `frontend`) konsisten:
  - Volume persisten `simpro_mysql_data:/var/lib/mysql` **tidak boleh disentuh/dihapus**.
  - `./database/migrations:/docker-entrypoint-initdb.d` mem-mount folder migrasi aktif (`01`–`07`).
  - `frontend/vite.config.js` mem-proxy `/api` ke `http://backend:5000` (cocok dengan nama service Docker `backend`).
- **`.gitignore` (root) & `frontend/.gitignore`**: Sudah mengabaikan `.env`, `.env.*`, `node_modules/`, `dist/`.
- **Temuan Penting Keamanan & Kebersihan:**
  1. `backend/.env-example2` mengandung secret hex JWT & password DB namun **tidak masuk** dalam `.gitignore` maupun `backend/.dockerignore` (risiko kebocoran ke git dan image Docker `COPY . .`).
  2. `backend/.env` merupakan duplikat `.env` root (ter-ignore git & dockerignore).
  3. `backend/Dockerfile` & `frontend/Dockerfile` menjalankan `npm run dev` (sesuai setup pengembangan Compose saat ini; tidak memblokir jalan container).
  4. Semua 21 variabel pada `.env` terbukti direferensikan di kode backend/frontend/compose.

---

## 14. Risiko dan Dampak Jika Dilakukan Penghapusan

| Target Penghapusan | Tingkat Risiko | Dampak & Mitigasi |
|---|---|---|
| 16 file frontend/asset UNUSED (`MosSection`, `ProgressSection`, `SitesSection`, `HeaderProfile`, `Sidebar`, `SuperAdminSidebar`, `DynamicSidebar`, `ProtectedRoutes`, `rbac.jsx`, `foto.jpg`, `ytp532.jpg`, `icons.svg`, `hero.png`, `react.svg`, `vite.svg`, `components/workspace/AdminProyekPages.jsx`) | **Sangat Rendah** | 0 dampak fungsional karena 0 importer dari `main.jsx`; justru memangkas ukuran folder `dist/` (~2,8 MB asset gambar hilang). |
| `frontend/public/Background.jpg` | **Sangat Rendah** | `AuthLayout.jsx` mem-bundle `src/assets/Background.jpg`. Hemat ~3,07 MB di `dist/`. |
| `backend/src/hooks/useRealWeather.js` | **Sangat Rendah** | React hook yang salah folder di backend; 0 referensi. |
| `package.json` & `package-lock.json` di root + `bcrypt` di `backend/package.json` | **Rendah** | Mempercepat build Docker backend (tanpa compile `bcrypt` native); tetap jalankan `npm install` / build ulang container untuk verifikasi. |
| `backend/.env-example2` & `backup_simpro.sql` & `backend/database/init.sql` & folder `database/init.sql/` | **Sangat Rendah** | Menutup celah kebocoran secret dari `.env-example2` dan membersihkan artefak V1 kosong. |
| `simpro_db_backup.sql` & `backend/src/utils/seedSuperAdmin.js` | **Sedang** | Jangan hapus tanpa backup terpisah; dibutuhkan bila ada provisioning/restore manual. |
| Endpoint `/api/fitur/materials*`, fungsi `material_master` di `logistikController`, migrasi `07`, & tabel `material_master` | **Sedang** | Meski UI sudah tidak memanggilnya, hapus kode route/controller hanya jika dipastikan tidak ada integrasi eksternal; **JANGAN `DROP TABLE` `material_master` atau tabel legacy sebelum backup penuh**. |
| `frontend/dist/` | **Rendah (Generated)** | Folder build otomatis; ter-ignore git, dapat dibersihkan namun akan dibuat ulang saat `npm run build`. |

---

## 15. Rekomendasi Cleanup (Menunggu Persetujuan Anda)

### A. Direkomendasikan untuk Dihapus (Aman / Risiko Sangat Rendah)
1. `backend/src/hooks/useRealWeather.js`
2. `backend/.env-example2` *(ganti dengan `.env.example` tanpa credential nyata jika diperlukan)*
3. `backend/database/init.sql` & folder kosong `database/init.sql/`
4. `backup_simpro.sql` & `README.md` (atau ganti `README.md` dengan dokumentasi SIMPRO)
5. Root `package.json` & `package-lock.json`
6. `frontend/public/Background.jpg`, `frontend/public/foto.jpg`, `frontend/public/ytp532.jpg`, `frontend/public/icons.svg`
7. `frontend/src/assets/hero.png`, `frontend/src/assets/react.svg`, `frontend/src/assets/vite.svg`
8. `frontend/src/components/ProtectedRoutes.jsx`, `HeaderProfile.jsx`, `Sidebar.jsx`, `SuperAdminSidebar.jsx`, `MosSection.jsx`, `ProgressSection.jsx`, `SitesSection.jsx`
9. `frontend/src/components/workspace/DynamicSidebar.jsx`, `frontend/src/components/workspace/AdminProyekPages.jsx`
10. `frontend/src/utils/rbac.jsx`
11. Dependency `bcrypt` dari `backend/package.json` (karena backend memakai `bcryptjs`)

### B. Direkomendasikan untuk Digabungkan / Direfaktor (Tahap Lanjutan)
1. **Rapikan Mounting Route Progress (`backend/src/index.js`):** Hapus mount ganda `app.use('/api/fitur', authenticateToken, progressRoutes)` atau rapikan `fiturRoutes.js` (`listProgress`/`createProgress` yang saat ini ter-shadow) agar hanya ada satu jalur API progress yang konsisten (`/api/progress*`).
2. **Rapikan Duplikasi Route & Controller Lama:**
   - Hapus `updateMos` dan `deleteMos` yang tidak lagi terhubung di `mosController.js`.
   - Evaluasi penghapusan duplikat route `PUT /api/users/profile` (`userRoutes.js`), `GET /api/mos/recap` (`mosRoutes.js`), dan `POST /api/proyek/:id/invitation-requests` (`proyekRoutes.js`).
   - Evaluasi penghentian endpoint `/api/fitur/materials*` beserta `listMaterialMaster`–`restoreMaterialMaster` di `logistikController.js` dan inisialisasi `material_master` di `ensureSchema.js`.
3. **Bersihkan Warning Oxlint Ringan:** Hapus state `feedback` yang tidak dirender di 5 file (`AdminProyekPages`, `QsWorkspacePages`, `ProjectManagerPages`, `LogistikWorkspacePages`, `SuperAdminPanel`) serta 3 import ikon tidak terpakai (`Building2`, `MapPin`, `Layers`) di `QsWorkspacePages.jsx`, dan tambahkan ikon `Boxes` ke `MobileNavigation.jsx`.

### C. Wajib Dipertahankan
1. Seluruh 46 file frontend aktif (`App.jsx`, `AppSidebar.jsx`, `ProjectWorkspaceLayout.jsx`, `ProjectWorkspaceContext.jsx`, 5 halaman utama, 6 halaman workspace, seluruh context Toast/Logout/Profile, komponen modal & autocomplete aktif).
2. Seluruh 30 file backend aktif (`index.js`, `authMiddleware`, `projectAccessMiddleware`, `permissionCatalog`, `ensureSchema`, seluruh route/controller/service aktif) + `utils/seedSuperAdmin.js` (CLI seeder).
3. `jspdf` dan `jspdf-autotable` di `frontend/package.json` (aktif dipakai oleh `ProjectManagerPages.jsx`).
4. Seluruh konfigurasi Docker & env utama (`.env`, `.gitignore`, `docker-compose.yml`, kedua `Dockerfile`, kedua `.dockerignore`, migrasi `01`–`06`), serta tabel `proyek_anggota` dan seluruh tabel operasional aktif.

---

## 16. Kesimpulan

Basis kode SIMPRO sudah berada pada arsitektur baru yang solid (workspace terpadu berbasis role & permission matrix dengan proteksi backend yang konsisten), namun masih menyisakan jejak transisi dari versi awal: **19 file UNUSED**, **4 file DUPLICATE** (termasuk `Background.jpg` 3,07 MB di `public/` dan `.env-example2` yang berisiko mengekspos secret), **4 file LEGACY**, serta beberapa duplikasi mount route di backend dan dependensi `bcrypt` / root `package.json` yang tidak terpakai.

Tidak ada file, kode, maupun struktur database yang diubah atau dihapus selama audit ini. Cleanup baru akan dijalankan setelah ada persetujuan eksplisit dari Anda mengenai daftar item mana saja yang ingin dieksekusi.
