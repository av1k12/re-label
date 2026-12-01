CREATE TABLE "InitialWatch" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "initials" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InitialWatch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InitialWatchSend" (
    "id" TEXT NOT NULL,
    "watchId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InitialWatchSend_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InitialWatch_token_key" ON "InitialWatch"("token");

CREATE UNIQUE INDEX "InitialWatch_email_initials_key" ON "InitialWatch"("email", "initials");

CREATE INDEX "InitialWatch_initials_idx" ON "InitialWatch"("initials");

CREATE UNIQUE INDEX "InitialWatchSend_watchId_listingId_key" ON "InitialWatchSend"("watchId", "listingId");

CREATE INDEX "InitialWatchSend_listingId_idx" ON "InitialWatchSend"("listingId");

ALTER TABLE "InitialWatchSend" ADD CONSTRAINT "InitialWatchSend_watchId_fkey" FOREIGN KEY ("watchId") REFERENCES "InitialWatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
