-- Stage 3: Sinkronisasi Data SSO is removed; users are added from Daftar User
-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "SsoSyncLog";
PRAGMA foreign_keys=on;
