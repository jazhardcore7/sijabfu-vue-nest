# SIJABFU test and demo report

4 December 2026, on `main` at `61d1303`, plus one fix that is not committed yet (see "Fixed").

## Summary

| Check | Result |
|---|---|
| `npm run build` (backend and frontend) | Passes |
| `npm run lint` (ESLint, type check, Prettier) | Passes |
| Backend tests (Jest and Supertest) | 511 of 511 pass, in 3 runs before the fix and 1 after it. None is flaky |
| Frontend tests (Vitest) | 145 of 145 pass (143 before, plus 2 for the fix) |
| Live demo in the browser, every role, through the fake SSO | 8 scenarios. 1 failure found and fixed, then everything passes |
| Security checks against the running API | 13 checks pass |
| JavaScript errors in the browser, errors in the server log | None |

The demos ran on a temporary database and upload folder (`backend/demo-check.db`, `backend/storage/demo-check`). Both are deleted. `backend/dev.db` and the files in `backend/storage/private` were not touched.

## Fixed

**A tab stopped saving after a new login in another tab.**
- *Seen:* a write sent with the previous session's CSRF token was refused, and the page said "Token keamanan tidak valid. Muat ulang halaman, lalu coba lagi." Every save, decision and chat message then failed until the page was reloaded.
- *Cause:* the frontend kept the token of the first session. Each login creates a new session with a new token.
- *Fix:* in [frontend/src/api/http.ts](../frontend/src/api/http.ts), when the API refuses a write for that exact reason, the page asks for a new token and sends the request once more. This cannot do anything twice, because the server refuses before any handler runs. Any other refusal, or a second CSRF refusal, still shows its message.
- *Tests:* 2 new tests in [frontend/src/api/http.spec.ts](../frontend/src/api/http.spec.ts). After the fix, the demo scenarios below ran with users switching inside one tab.

## Demo scenarios (live app, built-in browser)

### A. Pegawai Pusat, full lifecycle (Andi)
| Step | Result |
|---|---|
| "Kirim Usulan" without files | Refused with the list of the 8 missing documents |
| A PNG, and a `.pdf` that is not a PDF | Both refused: "Berkas harus berformat PDF." |
| 8 PDFs, "Kirim Usulan" | Sent, opens Pelacakan Status at 0% |
| Tim JF bell | "Usulan baru masuk", which leads to the Verifikasi detail and marks itself read |
| TMS without catatan or a flagged file | Refused with the LEGACY text |
| Flag the SKP with a note, TMS with catatan | Saved, status Perbaikan |
| Andi: bell and dashboard | "Usulan perlu perbaikan (TMS)", leading to Pengajuan. The dashboard shows Perbaikan, TMS and the catatan |
| Replace the SKP, "Kirim Ulang" | The SKP's flag is cleared, status Verifikasi, and the old catatan stays (PRD 13.6) |
| MS, "Tetapkan" with surat, "Selesaikan" with sertifikat and hasil UKOM | Each step saved. "Tetapkan" without a file is stopped by the required field |
| Andi opens the surat and sertifikat | Preview `inline`, Unduh `attachment`, names `surat-usulan-{nip}.pdf` and `sertifikat-ukom-{nip}.pdf`, `application/pdf`, `nosniff`. 3 notifications |
| New draft, then a Super Admin rolls back the finished proposal | Refused: "Pegawai ini sudah memiliki usulan aktif." (PRD 13.8) |
| Rollback of Budi's proposal from Disetujui to Verifikasi | Done, with the reason in the history, and Budi is notified. A Tim JF has no rollback button |

### B. Admin Satker path
| Step | Result |
|---|---|
| Picker | Only pegawai of province 32. A pegawai with an active proposal cannot be picked |
| SIMPEG sync, save a draft with 4 files | Saved |
| The proposed pegawai during the draft | Sees no draft, and its files are 403 (PRD 13.7) |
| Pegawai Daerah on Pengajuan | 403 page with the LEGACY reason |
| Send, TMS | The Admin gets a link to the edit page, the pegawai a link to Pelacakan Status (read only, no way to fix) |
| Fix a file, resend | Done |
| Scope | Pegawai outside the province 403. Other people's proposals 403 on edit and on tracker |
| Tracker list and detail, dashboard | The counts show only this Admin's proposals |

### C. Kelola Regulasi
| Step | Result |
|---|---|
| Upload | Done. A year past next year is stopped by the form's range check, and the API refuses it too (tested) |
| Edit with a new file | The download gives the new file |
| Pegawai | Finds it by search, opens it (download name `Perka-BKN-No-99-Tahun-2026.pdf`), and gets 403 on management |
| Delete with confirmation | Gone from the list, and the file is 404 |

### D. Chat
| Step | Result |
|---|---|
| Pegawai sends HTML | Shown as text. No image element is created |
| 2001 characters | Refused: "Pesan maksimal 2000 karakter." The counter shows 2001/2000 |
| Tim JF | Messenger badge 1 and the notification "Pesan baru dari Budi…" leading to `/messenger/1`. Opening the thread clears the badge |
| Reply | The pegawai gets badge 1 and a notification leading to `/chat` |

### E. Daftar User and SSO sync
| Step | Result |
|---|---|
| Deactivate Budi | Saved. Budi's SSO login is refused, and his session ends |
| Budi as Admin Satker with satker Pusat | Refused with the FR-SATKER-3 text. The form keeps what was typed |
| Super Admin demotes themselves | Refused |
| "Sinkronkan" with confirmation | "Sinkronisasi selesai: 1 user baru, 3 diperbarui, 0 gagal, 1 user tanpa data satker." The history gains a run |
| "Satker belum diisi" filter | Shows the one user without a satker |

## Security checks (running API)
| Check | Result |
|---|---|
| Guest on the dashboard or a file | 401 |
| POST without a CSRF token, or with a wrong one | 403 |
| Another pegawai's surat | 403 "Akses ditolak: Anda tidak dapat membuka dokumen ini." |
| `files/..%2f..%2fetc/1`, an id with SQL text | 404 |
| A 6 MB upload | 422 "Ukuran berkas maksimal 5 MB." |
| A posted `nip` or `namaLengkap` | Ignored: the identity comes from the account |
| Pegawai on a staff route | 403 with the role text |
| SSO login with an unknown NIP | 422, five times, then 429 |
| Session cookie | `HttpOnly; SameSite=Lax` |
| Response headers | CSP, `nosniff` and `X-Frame-Options: SAMEORIGIN` are present |

## Not covered, and notes
- **Password login:** NIP and password login was not demoed, because the demo passwords are random. Its tests pass (`auth.spec.ts`).
- **Polling:** the 5-second polling of chat was not watched live. Tests cover it with fake timers.
- **`npm audit`:** it reports 24 vulnerabilities (21 moderate, 3 high) in installed packages. Not looked into, because the versions are pinned.
- **HSTS:** Helmet sends `Strict-Transport-Security` over local HTTP. Browsers ignore it there.
