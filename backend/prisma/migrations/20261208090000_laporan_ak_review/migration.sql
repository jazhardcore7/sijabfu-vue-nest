-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_LaporanAngkaKredit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "tahun" INTEGER NOT NULL,
    "angkaKredit" REAL NOT NULL,
    "buktiPath" TEXT NOT NULL,
    "buktiName" TEXT NOT NULL,
    "buktiSize" INTEGER NOT NULL,
    "catatan" TEXT,
    "status" TEXT NOT NULL DEFAULT 'terkirim',
    "submittedAt" DATETIME NOT NULL,
    "reviewCatatan" TEXT,
    "reviewedById" INTEGER,
    "reviewedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LaporanAngkaKredit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "LaporanAngkaKredit_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_LaporanAngkaKredit" ("angkaKredit", "buktiName", "buktiPath", "buktiSize", "catatan", "createdAt", "id", "status", "submittedAt", "tahun", "updatedAt", "userId") SELECT "angkaKredit", "buktiName", "buktiPath", "buktiSize", "catatan", "createdAt", "id", "status", "submittedAt", "tahun", "updatedAt", "userId" FROM "LaporanAngkaKredit";
DROP TABLE "LaporanAngkaKredit";
ALTER TABLE "new_LaporanAngkaKredit" RENAME TO "LaporanAngkaKredit";
CREATE INDEX "LaporanAngkaKredit_tahun_idx" ON "LaporanAngkaKredit"("tahun");
CREATE INDEX "LaporanAngkaKredit_status_idx" ON "LaporanAngkaKredit"("status");
CREATE UNIQUE INDEX "LaporanAngkaKredit_userId_tahun_key" ON "LaporanAngkaKredit"("userId", "tahun");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

