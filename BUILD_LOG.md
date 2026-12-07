# Senja Cup — Build Log

Game sepak bola 5 lawan 5, **Senja FC** (oranye senja) vs **Bulan FC** (biru bulan),
laga 90 detik di stadion senja bawah lampu sorot. 100% self-contained: semua art
Canvas, semua SFX prosedural Web Audio API, tanpa URL eksternal.

## Yang dibangun

- `game/index.html` + 12 modul di `game/src/`, masing-masing satu tugas jelas:
  `config.js` (semua angka tuning), `random.js` (RNG seed), `audio.js` (SFX +
  sorakan penonton), `input.js` (keyboard/mouse/touch), `ball.js` (fisika bola:
  pantul, tiang, tembakan naik), `players.js` (formasi, stamina, tackle),
  `ai.js` (rekan support, lawan menyerang/bertahan, kiper), `world.js`
  (state machine title → kickoff → gol → full-time, operan, curian bola,
  jam pertandingan), `particles.js` (partikel, floating text, screen shake),
  `render.js` (stadion, lapangan, HUD, semua layar), `shots.js` (scene
  deterministik untuk screenshot), `main.js` (loop fixed-timestep 60 Hz).
- `main.ts` (ditulis segar, bukan salinan starter), `serve.ts`, `shots.json`,
  `LICENSE` (MIT), `README.md` (3 badge make.fun), `.makefun/owner.json`.
- `vendor/makefun-game.ts` = salinan kit apa adanya (sha256 terverifikasi sama).

## Play-test v1 (Playwright + Chromium headless, 1280x720)

- 4 shot staged + 1 sesi live penuh (title → Enter → main 20 detik dengan
  keyboard acak → tunggu full-time 90 detik → Enter Play Again).
- Hasil: **NOL console error** kecuali satu 404 favicon.
- Masalah yang ditemukan:
  1. Cover gagal: autopilot tidak mencetak gol (skor 0-1), forceGoal ikut gagal
     karena kiper menangkap bola yang ditempatkan.
  2. Banner GOOOL! ganda (floater + banner) bertumpuk.
  3. Jam tampil dua kali di scoreboard.
  4. Laga cenderung 0-0; away mendominasi penguasaan bola (10%-90%) dan
     mencetak gol di 5,5 detik.

## Revisi 1 (setelah v1)

- Favicon `data:` (404 hilang), hapus floater GOOOL! ganda, hapus duplikasi jam.
- `forceGoal`: bola ditempatkan 150px dari gawang, kecepatan tinggi + angkat
  tinggi + `noPickupUntil` sehingga tidak bisa ditangkap sebelum masuk.
- Bola: glow putih supaya terbaca saat diperkecil.
- Keseimbangan: kiper lebih cepat menyelam + jangkauan tangkap lebih besar,
  tembakan keras (>520) memantul dari pemain (kiper menepis, rebound hidup),
  operan rekan selalu bisa ditangkap, dribbling lebih lambat dari pressing,
  cooldown tembakan/operan AI, dan perbaikan bug besar: **ping-pong operan**
  (dua pemain mengoper bolak-balik tanpa henti di kickoff — ditemukan lewat
  log event) diatasi dengan `passCooldown` 1,2 detik, plus autopilot hanya
  menembak sekali per penguasaan bola.

## Play-test v2 (setelah revisi 1 + sweep 12 seed)

- Sweep simulasi Node (tanpa browser): laga kini kompetitif — contoh seed 3
  full-time 3-1 (Senja FC menang), seed 7 2-1, seed 5 1-1; tembakan dan
  penguasaan bola jauh lebih seimbang.
- Play-test browser ulang: **NOL console error**, semua screen tercapai
  (cover = goal 1-0, play = 1-0 di 00:42, goal = 1-0 di 00:30,
  full-time = 3-1), sesi live penuh berhasil sampai Play Again — bahkan
  sesi live dengan input acak menghasilkan satu gol Bulan FC (0-1, 01:29).
- Cek keterbacaan 300px: banner GOOOL! dan skor tetap terbaca di cover
  yang diperkecil.

## Verifikasi akhir

- `MAKEFUN_OUTPUT_DIR=<tmp> node main.ts` 2x → `dossier.json` byte-identical
  (701.299 byte, di bawah cap 1,5 MiB).
- Tidak ada referensi `http://`/`https://` di `game/` (grep kosong).
- Screenshot: 4 file JPEG 1280x720, masing-masing ≤ 256 KiB
  (1-cover.jpg 127,4 KiB; 2-play.jpg 117,4 KiB; 3-goal.jpg 121,8 KiB;
  4-fulltime.jpg 82,6 KiB).
- Seed screenshot: cover 11, play 7, goal 3, fulltime 3 (lihat `shots.json`).

## Screenshots

| File | Isi |
|---|---|
| `1-cover.jpg` | Perayaan gol Senja FC 1-0, menit 00:18, confetti di gawang |
| `2-play.jpg` | Perebutan bola di lingkaran tengah, 1-0, menit 00:42 |
| `3-goal.jpg` | Gol kedua suasana: GOOOL! Senja FC 1-0, menit 00:30 |
| `4-fulltime.jpg` | Layar full-time: Senja FC menang 3-1, statistik laga |
