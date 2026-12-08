-- CreateTable
CREATE TABLE "AngkaKredit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "nilai" REAL NOT NULL,
    "syncedAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AngkaKredit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LaporanAngkaKredit" (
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LaporanAngkaKredit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "AngkaKredit_userId_key" ON "AngkaKredit"("userId");

-- CreateIndex
CREATE INDEX "LaporanAngkaKredit_tahun_idx" ON "LaporanAngkaKredit"("tahun");

-- CreateIndex
CREATE UNIQUE INDEX "LaporanAngkaKredit_userId_tahun_key" ON "LaporanAngkaKredit"("userId", "tahun");
