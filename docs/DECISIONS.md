# Ekaria: keputusan dan perubahan terhadap PRD

PRD asli: [`PRD-Tailwind.pdf`](./PRD-Tailwind.pdf) (6 Des 2026, nama lama "Tailwind").
Dokumen ini mencatat keputusan yang mengubah atau melengkapi PRD. Kalau bertentangan, dokumen ini yang berlaku.

## 2026-12-08: nama, track, dan aturan antar-fitur

### Nama
Proyek bernama **Ekaria** (*eka* = satu, *aria* = udara/angin). "Tailwind" bentrok dengan Tailwind CSS.

### Aturan hackathon yang menjawab pertanyaan terbuka PRD
| Pertanyaan PRD | Jawaban (listing Superteam Earn) |
| --- | --- |
| Boleh ikut lebih dari satu track? | Satu proyek = satu track. Tim boleh ikut beberapa track dengan proyek berbeda. |
| Proyek yang dibangun sebelum 1 Des? | Boleh jika ada fitur baru yang terpisah sejak 1 Des. Ekaria dibangun dari nol mulai 7 Des. |
| Starter recipe | Recipe Builder Kit "with a new skin and little else" tidak dinilai. Ekaria tidak memakai recipe. |
| Klaim API key | Form akses paling lambat **12 Des 23:59 UTC**. Analyst gratis sampai 31 Des. |

Track target: **AI Agents** (framing: agent otonom yang keputusannya bisa diverifikasi, bukan sekadar bot trading).

### Aturan antar-fitur (menyelesaikan konflik)

1. **Exit darurat tidak menunggu commit.**
   Aturan "tanpa commit on-chain, tidak ada trade" berlaku untuk order normal (entry, take-profit, stop-loss, grid).
   Rug Shield dan kill-switch langsung menjual (slippage ≤ 5%), lalu **wajib** dicatat on-chain lewat `record_rescue`
   dengan `kind` = 0 (rug shield) atau 1 (kill switch). `record_rescue` tetap bisa dipanggil saat agent halt.

2. **Token yang di-rescue masuk daftar hitam permanen.**
   Health Gate memakai data 24 jam, sehingga skor token yang sedang di-rug bisa masih tinggi. Daftar hitam
   disimpan di database dan dicek oleh risk sebelum setiap buy.

3. **Posisi dikelola strategi yang membukanya.**
   Parameter strategi disimpan di posisi. Kalau regime berganti, posisi lama tetap dikelola strategi lamanya
   sampai ditutup. Mode baru hanya berlaku untuk posisi baru. Pengecualian: regime Danger (Halt) menutup posisi.

4. **Definisi long-tail.**
   Kandidat entry = token di luar major/stablecoin/LST (daftar `EXCLUDED_MINTS`), likuiditas antara ambang
   preset dan **$2 juta**. Semua pool tetap dinilai Health Gate untuk Token checker publik.

5. **Grid nonaktif di mode live.**
   Dengan modal $50–100, satu slot grid hanya ~$1 dan biaya tetap per swap (priority fee, rent akun token)
   memakan profit. Grid tetap berjalan di paper/dry. Diatur oleh `GLOBAL_RULES.gridEnabledLive`.

6. **Kebijakan commit.**
   Satu akun `Decision` ≈ 0,0009 SOL rent. Commit tiap 5 menit di mainnet ≈ 0,26 SOL/hari (desain v1; v2 di bawah menghapus biaya ini).
   `COMMIT_POLICY`: `every_cycle` (default paper/devnet, gratis) atau `trades_only` (default live/mainnet).
   Track record penuh dibangun di devnet; mainnet mencatat siklus yang benar-benar trade.

7. **Hash keputusan memuat input dan order.**
   JSON keputusan berisi snapshot data CoinGecko (harga, likuiditas, volume, buy/sell, waktu ambil),
   faktor Health Gate, nilai indikator, dan order yang akan dieksekusi. Verifier menampilkan semuanya,
   sehingga setiap angka bisa dilacak ke datanya (lensa juri track AI Agents).

8. **Skor turun di bawah ambang preset.**
   Posisi yang skornya jatuh di bawah `minHealthScore` preset (tapi masih ≥ 40) ditutup dengan slippage normal,
   melalui commit seperti order biasa. Di bawah 40, Rug Shield yang menutup.

9. **Cooldown restart hanya untuk buy.** Sell (stop-loss, take-profit) tetap jalan setelah restart.

10. **Rug Shield: klaim yang jujur.**
    Rug Shield mengurangi kerugian pada rug bertahap dan dump. Penarikan likuiditas dalam satu transaksi tidak
    bisa didahului. Rescue dari data historis diberi label `replay` dan ditampilkan sebagai REPLAY di UI.
    Trade paper diberi label `paper`. (Aturan hackathon: hasil rekaan = diskualifikasi.)

11. **Beat the Agent dikeluarkan dari scope.** Di luar fokus track AI Agents dan belum ada izin pemilik ide.

### Program on-chain
- Program ID (devnet/localnet): `7ev31yaPxTb11HqB574qu9H4HuwNuFUviF81C6siTDsc`
- Ukuran `.so`: ~239 KB → rent deploy mainnet ≈ 0,62 SOL (dicek `solana rent`, 11 Des 2026; saat deploy butuh ±1,25 SOL karena akun buffer sementara, lalu ±0,62 SOL kembali).
- Tes: 11/11 lolos di localnet (`anchor test`), termasuk skenario serangan.

## 2026-12-11: ledger v2 (audit keamanan + biaya)

Audit sebelum deploy pertama menemukan:

| # | Temuan | Tingkat | Perbaikan |
| --- | --- | --- | --- |
| 1 | Akun skor kesehatan memakai seed `["health", mint]` yang global. Siapa pun bisa membuat agent sendiri, menulis skor palsu untuk sebuah mint lebih dulu, dan menjadi pemilik permanen akun itu. Agent Ekaria tidak bisa lagi menulis skor mint tersebut. | Tinggi (griefing + data palsu) | Seed jadi `["health", agent, mint]`, field `updater` dihapus |
| 2 | Setiap keputusan membuat akun baru (rent ~0,0009 SOL, tidak kembali). Di mainnet dengan siklus 5 menit ±0,26 SOL/hari. | Biaya | Rantai hash di `Agent.head` + event. Commit hanya biaya transaksi (~0,000005 SOL), ±180× lebih murah |
| 3 | Bukti keputusan per akun tidak mendeteksi keputusan yang *tidak pernah* ditampilkan operator | Integritas | Rantai hash: menghapus, mengubah, atau mengubah urutan satu keputusan merusak `head` |
| 4 | `recorded_at + 3600` tanpa `checked_add` | Rendah | `checked_add` |
| 5 | Tidak ada kontak keamanan | Info | `security.txt` di program (standar Solana untuk peneliti bug bounty) + `SECURITY.md` |

Perubahan perilaku:
- Attest wajib urut naik (`seq ≥ next_attest_seq`); agent memang meng-attest berurutan.
- Verifier memeriksa event di transaksi commit (per baris) dan mencocokkan rantai penuh dengan `Agent.head` ("Verify all").
- Agent menulis skor kesehatan on-chain hanya saat nilainya berubah.
- Karena commit sekarang murah, `COMMIT_POLICY=every_cycle` juga layak di mainnet (aturan #6 tetap ada sebagai opsi).

Wallet: semua instruksi ditandatangani satu wallet (operator). Hak upgrade program dipegang wallet Dev, terpisah.

### Wallet (2026-12-11)
| Peran | Alamat | Kunci disimpan di |
| --- | --- | --- |
| Operator (agent: commit, attest, swap; deployer selama hackathon) | `EoLLnMNUrfMP23qxbC893GC6mzAdhyaLyfvwwrR1ek1Y` | file lokal `~/.config/solana/ekaria-operator.json` |
| Dev (upgrade authority final) | `228bys3eoG4W3FRLsUXjbL2wiWBJTME3xBeP2c4rDwSL` | wallet pemilik (tidak pernah di disk proyek) |
| Superteam Earn (hadiah) | akun terpisah milik pemilik | wallet pemilik |

Sebelum submit, pindahkan upgrade authority dari wallet operator ke wallet Dev:
`solana program set-upgrade-authority 7ev31yaPxTb11HqB574qu9H4HuwNuFUviF81C6siTDsc --new-upgrade-authority 228bys3eoG4W3FRLsUXjbL2wiWBJTME3xBeP2c4rDwSL --skip-new-upgrade-authority-signer-check -u devnet`

## 2026-12-12: LLM lokal gratis dan alasan yang berpijak pada data

- Otak AI: Ollama `llama3.2:3b` lokal (gratis). Modul `apps/agent/src/llm.ts` juga mendukung Gemini, Groq, dan OpenRouter lewat `LLM_PROVIDER`. Nama model dicatat di setiap keputusan (`model`).
- Model 3B sempat menaruh jawaban di dalam field `format` yang ia salin dari input; sekarang jawaban bersarang itu dibuka.
- **Catatan jujur:** keputusan devnet **#2–#5** (12 Des, ±14:50 UTC) memuat alasan yang disalin model dari contoh di prompt
  ("pool baru berumur 3 hari", "bolak-balik di dalam band Bollinger"), bukan dari data token itu. Keputusan itu sudah
  ter-commit di rantai hash dan sengaja tidak dihapus. Perbaikan: contoh kalimat dihapus dari prompt, dan alasan LLM yang
  tidak menyebut satu angka pun dari data ditolak (keputusan jatuh ke classifier deterministik).

## 2026-12-12: website dan teks agent dalam bahasa Inggris

Semua teks yang tampil di website (alasan Health Gate, alasan regime, catatan risk, detail Rug Shield, pesan error) dan
prompt LLM sekarang bahasa Inggris, mulai keputusan **#36**. Keputusan #0–#35 tetap berbahasa Indonesia karena teksnya
ikut di-hash dan sudah di-commit; Verifier menjelaskan hal ini.
