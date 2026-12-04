-- CreateTable
CREATE TABLE "SocialPost" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "gameDate" TIMESTAMP(3) NOT NULL,
    "authorType" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "authorHandle" TEXT NOT NULL,
    "authorAvatar" JSONB,
    "authorPlayerId" TEXT,
    "category" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "mediaCardJson" JSONB,
    "likesCount" INTEGER NOT NULL DEFAULT 0,
    "repostsCount" INTEGER NOT NULL DEFAULT 0,
    "userLiked" BOOLEAN NOT NULL DEFAULT false,
    "managerReply" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SocialPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialComment" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "authorType" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "authorHandle" TEXT NOT NULL,
    "authorPlayerId" TEXT,
    "content" TEXT NOT NULL,
    "likesCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SocialComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PressConference" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "gameDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "matchSummary" TEXT NOT NULL,
    "questionsJson" JSONB NOT NULL,
    "answersJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PressConference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SocialPost_saveId_createdAt_idx" ON "SocialPost"("saveId", "createdAt");

-- CreateIndex
CREATE INDEX "SocialComment_postId_createdAt_idx" ON "SocialComment"("postId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PressConference_matchId_key" ON "PressConference"("matchId");

-- CreateIndex
CREATE INDEX "PressConference_saveId_status_idx" ON "PressConference"("saveId", "status");

-- AddForeignKey
ALTER TABLE "SocialPost" ADD CONSTRAINT "SocialPost_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialComment" ADD CONSTRAINT "SocialComment_postId_fkey" FOREIGN KEY ("postId") REFERENCES "SocialPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PressConference" ADD CONSTRAINT "PressConference_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;
