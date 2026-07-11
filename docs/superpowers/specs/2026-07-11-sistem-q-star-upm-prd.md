# PRD: Sistem Q-STAR UPM

**Status:** Draf untuk semakan pengguna  
**Tarikh:** 11 Julai 2026  
**Pemilik produk:** Universiti Putra Malaysia (UPM)

## 1. Ringkasan Produk

Sistem Q-STAR UPM ialah sistem dalaman untuk mendigitalkan penarafan bintang pengurusan pentadbiran UPM. Sistem ini menggantikan pengumpulan dan pengiraan markah manual dengan aliran kerja yang terkawal, boleh diaudit, dan berasaskan data: Pentadbir menetapkan kitaran dan kriteria, Peneraju mengisi markah bagi 71 PTJ serta memuat naik bukti, Pentadbir menyemak dan menerbitkan keputusan rasmi, dan pengguna UPM melihat dashboard yang telah diterbitkan.

Sistem menggunakan pangkalan data sebagai sumber kebenaran. Excel, ranking, dashboard dan slip keputusan PDF ialah output rasmi yang dijana daripada data yang telah dikunci dan diterbitkan; Excel bukan sumber data utama.

## 2. Sumber dan Keutamaan Keperluan

1. **Keperluan utama (wajib dipatuhi):** `Cadangan Keperluan Pengguna Sistem Q-STAR UPM.pdf`, seksyen 3.0 hingga 6.0.
2. **Rujukan skor semasa:** `GS_PEMARKAHAN PENARAFAN BINTANG PENGURUSAN PENTADBIRAN UPM 2025_2026.xlsx`, khususnya format 2025/2026.
3. **Rujukan paparan dan hasil:** dashboard keseluruhan, dashboard PTJ, contoh keputusan keseluruhan, slip keputusan PTJ dan laporan penarafan yang dibekalkan.

Dokumen contoh 2022 dan 2023/2024 digunakan untuk bentuk laporan dan paparan sahaja. Wajaran lama 60%/25%/15% tidak terpakai. Model 2025/2026 dalam seksyen 6.0, iaitu 60%/30%/10%, mengatasi semua contoh lama.

## 3. Matlamat dan Kejayaan

- Merekodkan penilaian 71 PTJ secara konsisten untuk setiap kitaran tahunan.
- Memastikan setiap kriteria yang dihantar mempunyai satu bukti sokongan yang boleh diaudit.
- Menjana Excel, ranking, dashboard dan slip PDF daripada satu set data terkunci yang sama.
- Menghadkan data operasi kepada pihak yang diberi kuasa, sambil membolehkan semua pengguna UPM yang sah melihat keputusan keseluruhan selepas diterbitkan.
- Mengekalkan rekod sejarah bagi setiap kitaran dan setiap perubahan.

## 4. Skop

### Dalam skop

- Log masuk menggunakan e-mel dan kata laluan; hanya akaun `@upm.edu.my` dibenarkan.
- Empat paparan berasaskan kebenaran: Pentadbir, Peneraju, PTJ, dan Dashboard Keseluruhan UPM.
- Kitaran penilaian tahunan dengan sejarah read-only.
- Pentadbiran kriteria, sub-kriteria, wajaran/markah penuh, PTJ dan tugasan pengguna.
- Input markah ringkas bagi 71 PTJ untuk setiap kriteria Peneraju.
- Satu bukti mandatori bagi setiap kriteria Peneraju.
- Draf, hantar, pulang untuk pembetulan, pindaan Pentadbir, kelulusan, kunci, jana dan terbit.
- Pengiraan 2025/2026, penarafan bintang, ranking, eksport Excel, dashboard dan PDF.
- Audit trail menyeluruh.

### Di luar skop keluaran pertama

- Excel sebagai kaedah import markah atau sumber utama data.
- Akses tanpa log masuk.
- Memuat naik lebih daripada satu fail bukti bagi satu kriteria.
- Paparan markah PTJ lain dalam dashboard PTJ.

## 5. Peranan dan Kawalan Akses

Semua pengguna boleh menerima lebih daripada satu peranan atau tugasan. Sistem memaparkan satu menu gabungan yang menunjukkan semua modul yang dibenarkan untuk pengguna tersebut.

| Peranan/paparan | Kelayakan | Keupayaan |
| --- | --- | --- |
| **Dashboard Keseluruhan UPM** | Mana-mana pengguna yang telah log masuk menggunakan e-mel `@upm.edu.my` | Melihat keputusan rasmi yang sudah diterbitkan bagi semua 71 PTJ dan sejarah kitaran. |
| **Pentadbir** | Ditugaskan sebagai Pentadbir | Mengurus kitaran, PTJ, kriteria, Peneraju, pengguna PTJ, semakan, kelulusan, kunci, pengiraan, output dan penerbitan. Lebih daripada seorang boleh ditugaskan. |
| **Peneraju** | Ditugaskan kepada satu atau lebih kriteria | Mengisi markah semua 71 PTJ hanya bagi kriteria yang ditugaskan; mengurus satu bukti; menyimpan draf dan menghantar. Lebih daripada seorang boleh ditugaskan. |
| **PTJ** | Ditugaskan kepada satu atau lebih PTJ | Melihat dashboard dan slip PDF rasmi PTJ sendiri; melihat senarai ranking PTJ tanpa markah PTJ lain. Lebih daripada seorang pengguna boleh ditugaskan bagi setiap PTJ. |

Pentadbir ialah peranan pentadbiran tertinggi dalam skop ini. Tiada peranan Super Admin yang berasingan.

## 6. Struktur Kitaran dan Pemarkahan 2025/2026

Setiap kitaran menyimpan konfigurasi sendiri, markah, bukti, tugasan, output dan snapshot penerbitan. Pentadbir boleh mencipta kitaran baharu dan mengkonfigurasi nama/teks kriteria, sub-kriteria, wajaran, markah penuh serta Peneraju, dengan syarat jumlah dan formula penilaian mematuhi struktur di bawah.

### A. Komponen Pengurusan — 60%

Enam kriteria, masing-masing maksimum 10 markah:

1. Indeks Akauntabiliti — Bahagian Audit Dalam.
2. Sumber Manusia — Pejabat Pendaftar.
3. Pengurusan Keselamatan dan Kesihatan Pekerjaan — Pejabat Pengurusan Keselamatan dan Kesihatan Pekerjaan.
4. Pengurusan Laman Web — Pusat Pembangunan Maklumat dan Komunikasi / iDEC.
5. Pengurusan Kualiti — Pusat Jaminan Kualiti.
6. Citra Putra (KPI UPM / Pelan Tindakan Peringkat Fungsian dan Aras) — Pusat Strategi dan Perhubungan Korporat.

**Formula:** `A = jumlah enam markah`, maksimum 60.

### B. Komponen Transformasi — 30%

Lima kriteria, masing-masing maksimum 10 markah:

1. Pelaksanaan Inovasi Dalam Perkhidmatan — Pejabat Timbalan Naib Canselor (Penyelidikan dan Inovasi).
2. Pelaksanaan Kualiti Persekitaran Tempat Kerja (Amalan EKSA) — Pusat Jaminan Kualiti.
3. Jaringan Industri / Jaringan Komuniti — Pejabat Timbalan Naib Canselor (Jaringan Industri dan Masyarakat).
4. Kelestarian Hijau — Pusat Strategi dan Perhubungan Korporat.
5. Transformasi Digital — Pusat Pembangunan Maklumat dan Komunikasi / iDEC.

**Formula:** `B = jumlah tiga markah tertinggi daripada lima markah`, maksimum 30. Dua markah yang lebih rendah tidak dikira dalam jumlah keseluruhan, tetapi kekal dipaparkan dalam rekod/audit dan output yang berkaitan.

### C. Komponen Pengurusan Pelanggan — 10%

Tiga kriteria di bawah peneraju Pusat Strategi dan Perhubungan Korporat:

1. Kajian Kepuasan Pelanggan — maksimum 4 markah.
2. Piagam Pelanggan — maksimum 4 markah.
3. Pengurusan Maklum Balas Pelanggan — maksimum 2 markah.

**Formula:** `C = 4% + 4% + 2%`, maksimum 10.

### Jumlah, penarafan dan ranking

- `Jumlah keseluruhan = A + B + C`, maksimum 100.
- Markah dalaman disimpan dengan ketepatan yang mencukupi; paparan dan output rasmi menggunakan dua tempat perpuluhan.
- Penarafan bintang ialah:

| Bintang | Julat markah |
| --- | --- |
| 1 | 0.00% – 59.99% |
| 2 | 60.00% – 69.99% |
| 3 | 70.00% – 79.99% |
| 4 | 80.00% – 89.99% |
| 5 | 90.00% – 100.00% |

- Ranking disusun mengikut jumlah keseluruhan menurun. Jika markah terikat, PTJ disusun mengikut nama PTJ secara abjad menaik.

## 7. Aliran Kerja

```mermaid
flowchart LR
  A[Pentadbir: cipta kitaran, kriteria dan tugasan] --> B[Peneraju: isi jadual 71 PTJ dan muat naik satu bukti]
  B --> C{Semakan Pentadbir}
  C -->|Pulang untuk pembetulan| B
  C -->|Pinda terus dengan sebab audit| C
  C -->|Lulus| D[Kunci data]
  D --> E[Jana Excel, ranking dan slip PDF]
  E --> F[Terbit snapshot rasmi]
  F --> G[PTJ: dashboard sendiri, ranking tanpa markah lain dan PDF]
  F --> H[UPM: dashboard keseluruhan]
```

### Status kriteria

1. **Draf:** Peneraju masih mengisi jadual markah dan/atau bukti.
2. **Dihantar:** Peneraju menghantar kriteria kepada Pentadbir untuk semakan.
3. **Dipulangkan:** Pentadbir memberi sebab pembetulan; Peneraju boleh membetulkan dan menghantar semula.
4. **Diluluskan:** Pentadbir menerima data kriteria.
5. **Dikunci:** Set data kitaran dimuktamadkan untuk jana output.
6. **Diterbitkan:** Snapshot output rasmi tersedia kepada PTJ dan pengguna UPM.

Pentadbir boleh meminda markah secara langsung sebelum penguncian. Setiap pindaan mesti mempunyai sebab dan direkodkan dalam audit trail. Pembetulan selepas penerbitan memerlukan rekod audit, penjanaan semula output dan penerbitan snapshot baharu; versi terdahulu kekal sebagai sejarah.

## 8. Keperluan Fungsian

### 8.1 Pengesahan dan navigasi

- Sistem mesti meminta e-mel dan kata laluan pada satu halaman log masuk.
- Sistem mesti menolak e-mel di luar domain `@upm.edu.my`.
- Selepas log masuk, sistem mesti menunjukkan menu gabungan, bukan pemilih peranan yang berasingan.
- Akses halaman dan data mesti diperiksa pada pelayan; menyembunyikan item menu sahaja tidak mencukupi.

### 8.2 Pentadbir

- Mencipta, mengemas kini, mengarkib dan memilih kitaran penilaian tahunan.
- Mengurus senarai tepat 71 PTJ bagi kitaran, termasuk nama PTJ dan pengguna PTJ yang ditugaskan.
- Mencipta dan menyelenggara kriteria/sub-kriteria melalui medan teks ringkas, termasuk markah penuh, komponen, peneraju dan teks penerangan.
- Menugaskan lebih daripada seorang Peneraju kepada satu kriteria dan lebih daripada seorang pengguna kepada satu PTJ.
- Melihat status semua kriteria, jadual markah, satu bukti bagi setiap kriteria, serta sejarah perubahan.
- Memulangkan kriteria dengan maklum balas; meminda markah sebelum penguncian dengan alasan wajib; meluluskan dan mengunci data.
- Menjana Excel rasmi, ranking, dashboard dan slip PDF daripada set data terkunci yang sama.
- Menerbitkan dan, apabila perlu, menerbitkan semula snapshot rasmi.

### 8.3 Peneraju

- Melihat hanya kriteria yang ditugaskan dalam kitaran aktif.
- Bagi setiap kriteria, mengisi satu jadual yang mengandungi tepat 71 baris PTJ dengan medan markah numerik yang mudah.
- Menyimpan draf tanpa menerbitkan atau mengubah dashboard.
- Memuat naik tepat satu fail bukti pada aras kriteria, bukan satu fail bagi setiap markah PTJ.
- Menggantikan fail bukti sebelum penguncian, dengan rekod audit.
- Menghantar hanya apabila semua 71 markah sah dan satu fail bukti dibekalkan.
- Melihat sebab kriteria dipulangkan dan menghantar semula selepas pembetulan.

### 8.4 Dashboard PTJ

- Memaparkan hanya keputusan rasmi yang diterbitkan bagi PTJ yang ditugaskan kepada pengguna.
- Mencontohi `Contoh Dashboard DASHBOARD PTJ`: nama PTJ, tempoh penilaian, jumlah markah, bintang, kedudukan, pecahan komponen, markah sub-komponen, skala bintang dan nota keputusan.
- Memaparkan senarai lengkap benchmarking yang mengandungi nama semua PTJ dan kedudukan sahaja; markah PTJ lain tidak boleh dipaparkan.
- Membenarkan muat turun slip keputusan PDF PTJ sendiri selepas penerbitan.

### 8.5 Dashboard Keseluruhan UPM

- Tersedia kepada semua pengguna `@upm.edu.my` yang telah log masuk, selepas penerbitan sahaja.
- Mencontohi `Contoh DASHBOARD KESELURUHAN UPM`: jumlah PTJ dinilai, purata markah, markah tertinggi/rendah, agihan bintang, jadual ranking penuh dengan markah, ringkasan komponen/rating dan skala penarafan.
- Membenarkan pemilihan kitaran sejarah yang telah diterbitkan.
- Tidak memaparkan draf, markah belum lulus atau snapshot yang belum diterbitkan.

### 8.6 Output rasmi

- Excel rasmi untuk Pentadbir mesti menyenaraikan markah kriteria, jumlah komponen, jumlah keseluruhan, bintang dan ranking bagi semua PTJ.
- Slip keputusan PDF PTJ mesti mengandungi butiran komponen/kriteria, markah, markah penuh, jumlah keseluruhan, bintang dan kedudukan, mengikut rujukan contoh yang diberi.
- Excel, ranking, PDF dan dashboard daripada satu penerbitan mesti menggunakan ID snapshot yang sama dan mengandungi keputusan yang sama.

## 9. Pengesahan, Ralat dan Audit

- Markah mesti nombor antara sifar dan markah penuh kriteria. Sistem mesti memberi ralat yang jelas bagi nilai kosong, bukan nombor atau di luar julat.
- Satu kriteria tidak boleh dihantar jika mana-mana daripada 71 markah kosong atau fail bukti tiada/tidak sah.
- Jenis fail dibenarkan: `.doc`, `.docx`, `.pdf`, `.xls`, `.xlsx`, `.png`. Sistem mesti menyemak sambungan dan jenis kandungan fail, serta menggunakan had saiz fail yang boleh dikonfigurasi Pentadbir.
- Pengguna tidak boleh membaca, memuat turun, menukar atau meneka URL data di luar peranan/tugasan mereka.
- Audit trail mesti merekod pengguna, masa, tindakan, kitaran, kriteria/PTJ yang terjejas, nilai sebelum dan selepas, alasan, status, fail bukti dan ID snapshot output apabila berkaitan.
- Rekod audit adalah tambah-sahaja dan tidak boleh dipadam oleh pengguna aplikasi.

## 10. Keperluan Reka Bentuk dan Bukan Fungsian

- Fail `logo.png` yang dibekalkan mesti berada di bahagian kiri atas pada setiap halaman sistem, termasuk log masuk.
- Gaya visual dashboard mestilah berpandukan dashboard keseluruhan dan dashboard PTJ yang dibekalkan; identiti UPM, hierarki maklumat dan kebolehbacaan jadual adalah keutamaan.
- Bahasa Melayu ialah bahasa utama antara muka dan output.
- Antara muka perlu responsif; kemasukan jadual 71 PTJ dioptimumkan untuk skrin desktop/laptop.
- Kata laluan tidak boleh disimpan dalam teks biasa. Sesi dan data sensitif mesti dilindungi menggunakan kawalan akses berasaskan peranan di pelayan.
- Sejarah kitaran, markah, bukti dan snapshot penerbitan mesti kekal boleh dibaca selepas kitaran ditutup.

## 11. Keperluan Teknologi, Portabiliti dan Migrasi

Pelaksanaan awal boleh menggunakan Next.js dan Supabase, tetapi sistem mesti direka supaya UPM boleh memindahkan aplikasi ke stack rasmi UPM pada masa hadapan tanpa menukar logik penarafan Q-STAR.

- Next.js digunakan sebagai lapisan aplikasi dan antara muka. Semua logik penting seperti semakan peranan, formula markah, ranking, penerbitan snapshot, audit trail, eksport Excel dan PDF mesti berada di lapisan aplikasi/domain atau pangkalan data aplikasi, bukan hanya di kod paparan.
- Supabase boleh digunakan untuk PostgreSQL, pengesahan, dan storan fail pada fasa awal.
- Skema data mesti menggunakan PostgreSQL standard setakat yang praktikal. Ciri khusus Supabase hanya boleh digunakan sebagai lapisan infrastruktur, bukan sebagai satu-satunya tempat menyimpan logik bisnes Q-STAR.
- Migrasi skema mesti disimpan dalam repositori projek supaya struktur data boleh dibina semula di persekitaran UPM.
- Peranan Q-STAR mesti disimpan dalam jadual aplikasi sendiri, bukan dalam metadata pengguna yang boleh diubah oleh pengguna.
- Aplikasi mesti mempunyai sempadan penyedia pengesahan. Supabase Auth digunakan pada fasa awal, tetapi ia mesti boleh diganti dengan SSO/LDAP/Azure AD/penyedia UPM lain dengan memetakan e-mel `@upm.edu.my` kepada rekod pengguna Q-STAR yang stabil.
- Aplikasi mesti mempunyai sempadan penyedia storan. Supabase Storage digunakan pada fasa awal, tetapi metadata bukti mesti menyimpan maklumat neutral seperti ID fail, nama asal, jenis fail, checksum, saiz, kriteria, kitaran dan pemilik. Fail bukti mesti boleh disalin ke storan UPM seperti S3-compatible storage, MinIO, NAS atau storan dalaman lain.
- Kata laluan pengguna tidak dianggap aset migrasi utama. Jika UPM menukar penyedia pengesahan, pengguna perlu menggunakan SSO UPM atau aliran tetapan semula kata laluan yang diluluskan UPM.
- Handover mesti menyediakan eksport pangkalan data, salinan fail bukti, migrasi skema, pemboleh ubah persekitaran, dokumentasi deployment, dan skrip semakan integriti untuk membandingkan bilangan PTJ, kriteria, markah, bukti, snapshot, Excel, PDF dan audit trail.
- Proses migrasi ke stack UPM mesti dibuat melalui persekitaran staging terlebih dahulu, diikuti tempoh read-only/cutover, semakan integriti, dan pelan rollback kepada sistem asal jika pengesahan gagal.

## 12. Kriteria Penerimaan

1. Pengguna luar domain `@upm.edu.my` tidak boleh log masuk; pengguna UPM yang sah boleh melihat dashboard keseluruhan hanya selepas keputusan diterbitkan.
2. Pentadbir boleh menugaskan beberapa orang kepada peranan Pentadbir, Peneraju dan PTJ; pengguna berbilang peranan menerima menu gabungan yang betul.
3. Peneraju bagi satu kriteria hanya melihat kriterianya, boleh mengisi 71 markah, dan tidak boleh menghantar tanpa satu bukti yang dibenarkan.
4. Pentadbir boleh memulangkan, meminda dengan alasan, meluluskan dan mengunci. Semua tindakan mempunyai audit trail yang lengkap.
5. Formula A, B dan C menghasilkan jumlah maksimum 60, 30 dan 10; Komponen B hanya mengambil tiga markah tertinggi.
6. Sempadan 1–5 bintang dan ranking berasaskan markah menurun/nama PTJ menaik diuji termasuk kes markah terikat.
7. Sebelum penerbitan, dashboard PTJ dan dashboard keseluruhan tidak memaparkan keputusan kitaran tersebut.
8. Selepas penerbitan, Excel, ranking, PDF dan kedua-dua dashboard menunjukkan data snapshot yang sama.
9. Dashboard PTJ memaparkan markah PTJ sendiri serta nama/kedudukan semua PTJ, tetapi tidak memaparkan markah PTJ lain.
10. Dashboard keseluruhan memaparkan semua keputusan yang diterbitkan, sejajar dengan `Contoh DASHBOARD KESELURUHAN UPM`.
11. Pelaksanaan Next.js dan Supabase mempunyai skema migrasi, sempadan auth/storage, dan dokumentasi handover yang membolehkan pemindahan ke stack UPM tanpa mengubah formula, workflow, audit trail atau snapshot rasmi.
