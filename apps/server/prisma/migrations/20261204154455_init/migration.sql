-- CreateTable
CREATE TABLE "DataProvider" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "baseUrl" TEXT,
    "isLive" BOOLEAN NOT NULL DEFAULT false,
    "dailyQuota" INTEGER NOT NULL DEFAULT 100,
    "usedQuotaToday" INTEGER NOT NULL DEFAULT 0,
    "quotaResetAt" TIMESTAMP(3),
    "licenseNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DataProvider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataSyncLog" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "dataVersion" TEXT NOT NULL,
    "recordsFetched" INTEGER NOT NULL DEFAULT 0,
    "recordsUpserted" INTEGER NOT NULL DEFAULT 0,
    "recordsSkipped" INTEGER NOT NULL DEFAULT 0,
    "conflictsCount" INTEGER NOT NULL DEFAULT 0,
    "apiCallsUsed" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "DataSyncLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RealCompetition" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameZh" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "tier" INTEGER NOT NULL DEFAULT 1,
    "isPlayable" BOOLEAN NOT NULL DEFAULT false,
    "dataVersion" TEXT NOT NULL DEFAULT '1.0.0',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RealCompetition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RealSeason" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RealSeason_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RealClub" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "competitionId" TEXT,
    "name" TEXT NOT NULL,
    "nameZh" TEXT NOT NULL,
    "shortName" TEXT NOT NULL,
    "tla" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "city" TEXT,
    "stadiumName" TEXT,
    "stadiumCapacity" INTEGER,
    "foundedYear" INTEGER,
    "primaryColor" TEXT NOT NULL DEFAULT '#1d4ed8',
    "secondaryColor" TEXT NOT NULL DEFAULT '#ffffff',
    "reputation" INTEGER NOT NULL DEFAULT 70,
    "budgetTier" TEXT NOT NULL DEFAULT 'mid-table',
    "dataVersion" TEXT NOT NULL DEFAULT '1.0.0',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RealClub_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RealPlayer" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameZh" TEXT,
    "dateOfBirth" TIMESTAMP(3) NOT NULL,
    "nationality" TEXT NOT NULL,
    "primaryPos" TEXT NOT NULL,
    "secondaryPos" TEXT[],
    "preferredFoot" TEXT NOT NULL DEFAULT 'right',
    "heightCm" INTEGER,
    "weightKg" INTEGER,
    "marketValueEur" INTEGER NOT NULL DEFAULT 10000000,
    "estimatedWageEur" INTEGER NOT NULL DEFAULT 50000,
    "baseCa" INTEGER NOT NULL DEFAULT 120,
    "basePa" INTEGER NOT NULL DEFAULT 135,
    "modelVersion" TEXT NOT NULL DEFAULT 'attr-v1',
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.75,
    "estimationNote" TEXT,
    "manualOverride" JSONB,
    "dataVersion" TEXT NOT NULL DEFAULT '1.0.0',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RealPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RealSquadMembership" (
    "id" TEXT NOT NULL,
    "realClubId" TEXT NOT NULL,
    "realPlayerId" TEXT NOT NULL,
    "squadUnit" TEXT NOT NULL DEFAULT 'FIRST_TEAM',
    "shirtNumber" INTEGER,
    "joinedAt" TIMESTAMP(3),
    "contractEnd" TIMESTAMP(3),
    "isLoan" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RealSquadMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RealFixture" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "matchday" INTEGER NOT NULL,
    "kickoffAt" TIMESTAMP(3) NOT NULL,
    "homeClubId" TEXT NOT NULL,
    "awayClubId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "homeGoals" INTEGER,
    "awayGoals" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RealFixture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RealTransfer" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "realPlayerId" TEXT NOT NULL,
    "fromClubName" TEXT,
    "toClubName" TEXT NOT NULL,
    "transferDate" TIMESTAMP(3) NOT NULL,
    "feeEur" INTEGER,
    "transferType" TEXT NOT NULL DEFAULT 'PERMANENT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RealTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RealPlayerStatistics" (
    "id" TEXT NOT NULL,
    "realPlayerId" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "appearances" INTEGER NOT NULL DEFAULT 0,
    "minutes" INTEGER NOT NULL DEFAULT 0,
    "goals" INTEGER NOT NULL DEFAULT 0,
    "assists" INTEGER NOT NULL DEFAULT 0,
    "shots" INTEGER NOT NULL DEFAULT 0,
    "keyPasses" INTEGER NOT NULL DEFAULT 0,
    "passAccuracy" DOUBLE PRECISION NOT NULL DEFAULT 0.78,
    "tackles" INTEGER NOT NULL DEFAULT 0,
    "interceptions" INTEGER NOT NULL DEFAULT 0,
    "saves" INTEGER NOT NULL DEFAULT 0,
    "rating" DOUBLE PRECISION NOT NULL DEFAULT 6.8,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RealPlayerStatistics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'zh-CN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaveGame" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'SINGLE_PLAYER',
    "currentDate" TIMESTAMP(3) NOT NULL,
    "seasonYear" INTEGER NOT NULL DEFAULT 2025,
    "seasonLabel" TEXT NOT NULL DEFAULT '2025/26',
    "currentMatchday" INTEGER NOT NULL DEFAULT 1,
    "realDataSnapshotVer" TEXT NOT NULL DEFAULT '1.0.0',
    "realDataProvider" TEXT NOT NULL DEFAULT 'local-snapshot',
    "rngSeed" INTEGER NOT NULL DEFAULT 20250816,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SaveGame_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Manager" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nationality" TEXT NOT NULL DEFAULT 'CN',
    "reputation" INTEGER NOT NULL DEFAULT 55,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Manager_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManagerClub" (
    "id" TEXT NOT NULL,
    "managerId" TEXT NOT NULL,
    "gameClubId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "isCurrent" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ManagerClub_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaveSnapshot" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "gameDate" TIMESTAMP(3) NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SaveSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaveEvent" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "gameDate" TIMESTAMP(3) NOT NULL,
    "type" TEXT NOT NULL,
    "actorId" TEXT,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SaveEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameClub" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "realClubId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameZh" TEXT NOT NULL,
    "shortName" TEXT NOT NULL,
    "tla" TEXT NOT NULL,
    "primaryColor" TEXT NOT NULL,
    "secondaryColor" TEXT NOT NULL,
    "stadiumName" TEXT NOT NULL,
    "stadiumCapacity" INTEGER NOT NULL DEFAULT 40000,
    "reputation" INTEGER NOT NULL DEFAULT 70,
    "clubArchetype" TEXT NOT NULL DEFAULT 'mid-table',
    "boardConfidence" INTEGER NOT NULL DEFAULT 70,
    "fanSatisfaction" INTEGER NOT NULL DEFAULT 70,
    "trainingFacility" INTEGER NOT NULL DEFAULT 14,
    "youthFacility" INTEGER NOT NULL DEFAULT 14,
    "boardObjective" TEXT NOT NULL DEFAULT '确保英超中游排名',
    "isUserControlled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "GameClub_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameClubFinances" (
    "id" TEXT NOT NULL,
    "gameClubId" TEXT NOT NULL,
    "balanceEur" INTEGER NOT NULL DEFAULT 80000000,
    "transferBudgetEur" INTEGER NOT NULL DEFAULT 40000000,
    "wageBudgetWeeklyEur" INTEGER NOT NULL DEFAULT 2000000,
    "currentWageWeeklyEur" INTEGER NOT NULL DEFAULT 1500000,
    "sponsorIncomeAnnualEur" INTEGER NOT NULL DEFAULT 35000000,

    CONSTRAINT "GameClubFinances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GamePlayer" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "realPlayerId" TEXT,
    "gameClubId" TEXT,
    "name" TEXT NOT NULL,
    "nameZh" TEXT,
    "age" INTEGER NOT NULL,
    "dateOfBirth" TIMESTAMP(3) NOT NULL,
    "nationality" TEXT NOT NULL,
    "primaryPos" TEXT NOT NULL,
    "secondaryPos" TEXT[],
    "preferredFoot" TEXT NOT NULL DEFAULT 'right',
    "squadUnit" TEXT NOT NULL DEFAULT 'FIRST_TEAM',
    "shirtNumber" INTEGER,
    "marketValueEur" INTEGER NOT NULL DEFAULT 10000000,
    "currentAbility" INTEGER NOT NULL DEFAULT 120,
    "potentialAbility" INTEGER NOT NULL DEFAULT 135,
    "reputation" INTEGER NOT NULL DEFAULT 65,
    "isCaptain" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "GamePlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GamePlayerAttributes" (
    "id" TEXT NOT NULL,
    "gamePlayerId" TEXT NOT NULL,
    "passing" INTEGER NOT NULL DEFAULT 10,
    "finishing" INTEGER NOT NULL DEFAULT 10,
    "dribbling" INTEGER NOT NULL DEFAULT 10,
    "firstTouch" INTEGER NOT NULL DEFAULT 10,
    "crossing" INTEGER NOT NULL DEFAULT 10,
    "heading" INTEGER NOT NULL DEFAULT 10,
    "tackling" INTEGER NOT NULL DEFAULT 10,
    "marking" INTEGER NOT NULL DEFAULT 10,
    "technique" INTEGER NOT NULL DEFAULT 10,
    "freeKick" INTEGER NOT NULL DEFAULT 10,
    "corners" INTEGER NOT NULL DEFAULT 10,
    "penalty" INTEGER NOT NULL DEFAULT 10,
    "decisions" INTEGER NOT NULL DEFAULT 10,
    "anticipation" INTEGER NOT NULL DEFAULT 10,
    "vision" INTEGER NOT NULL DEFAULT 10,
    "composure" INTEGER NOT NULL DEFAULT 10,
    "concentration" INTEGER NOT NULL DEFAULT 10,
    "teamwork" INTEGER NOT NULL DEFAULT 10,
    "leadership" INTEGER NOT NULL DEFAULT 10,
    "determination" INTEGER NOT NULL DEFAULT 10,
    "workRate" INTEGER NOT NULL DEFAULT 10,
    "aggression" INTEGER NOT NULL DEFAULT 10,
    "positioning" INTEGER NOT NULL DEFAULT 10,
    "pace" INTEGER NOT NULL DEFAULT 10,
    "acceleration" INTEGER NOT NULL DEFAULT 10,
    "stamina" INTEGER NOT NULL DEFAULT 10,
    "strength" INTEGER NOT NULL DEFAULT 10,
    "balance" INTEGER NOT NULL DEFAULT 10,
    "agility" INTEGER NOT NULL DEFAULT 10,
    "jumping" INTEGER NOT NULL DEFAULT 10,
    "naturalFitness" INTEGER NOT NULL DEFAULT 10,
    "gkReflexes" INTEGER NOT NULL DEFAULT 5,
    "gkHandling" INTEGER NOT NULL DEFAULT 5,
    "gkOneOnOnes" INTEGER NOT NULL DEFAULT 5,
    "gkRushingOut" INTEGER NOT NULL DEFAULT 5,
    "gkAerialReach" INTEGER NOT NULL DEFAULT 5,
    "gkPositioning" INTEGER NOT NULL DEFAULT 5,
    "gkKicking" INTEGER NOT NULL DEFAULT 5,
    "gkThrowing" INTEGER NOT NULL DEFAULT 5,
    "modelVersion" TEXT NOT NULL DEFAULT 'attr-v1',
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.75,
    "estimationNote" TEXT,

    CONSTRAINT "GamePlayerAttributes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GamePlayerDevelopment" (
    "id" TEXT NOT NULL,
    "gamePlayerId" TEXT NOT NULL,
    "trainingFocus" TEXT NOT NULL DEFAULT 'BALANCED',
    "growthTrend" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "minutesSeason" INTEGER NOT NULL DEFAULT 0,
    "professionalism" INTEGER NOT NULL DEFAULT 13,

    CONSTRAINT "GamePlayerDevelopment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GamePlayerCondition" (
    "id" TEXT NOT NULL,
    "gamePlayerId" TEXT NOT NULL,
    "fitness" INTEGER NOT NULL DEFAULT 92,
    "sharpness" INTEGER NOT NULL DEFAULT 85,
    "fatigue" INTEGER NOT NULL DEFAULT 12,
    "morale" INTEGER NOT NULL DEFAULT 75,
    "injuryRisk" INTEGER NOT NULL DEFAULT 10,
    "suspendedMatches" INTEGER NOT NULL DEFAULT 0,
    "yellowCardsSeason" INTEGER NOT NULL DEFAULT 0,
    "formLast5" DOUBLE PRECISION[],

    CONSTRAINT "GamePlayerCondition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GamePlayerInjury" (
    "id" TEXT NOT NULL,
    "gamePlayerId" TEXT NOT NULL,
    "injuryType" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "expectedReturn" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "GamePlayerInjury_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameContract" (
    "id" TEXT NOT NULL,
    "gamePlayerId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "wageWeeklyEur" INTEGER NOT NULL DEFAULT 50000,
    "appearanceBonus" INTEGER NOT NULL DEFAULT 5000,
    "goalBonus" INTEGER NOT NULL DEFAULT 5000,
    "releaseClauseEur" INTEGER,
    "squadRole" TEXT NOT NULL DEFAULT 'REGULAR_STARTER',
    "startedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameStaff" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "gameClubId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "nationality" TEXT NOT NULL DEFAULT 'ENG',
    "age" INTEGER NOT NULL DEFAULT 42,

    CONSTRAINT "GameStaff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameStaffAttributes" (
    "id" TEXT NOT NULL,
    "gameStaffId" TEXT NOT NULL,
    "tactical" INTEGER NOT NULL DEFAULT 13,
    "coaching" INTEGER NOT NULL DEFAULT 13,
    "judgingCa" INTEGER NOT NULL DEFAULT 13,
    "judgingPa" INTEGER NOT NULL DEFAULT 13,
    "medical" INTEGER NOT NULL DEFAULT 12,
    "youthWorking" INTEGER NOT NULL DEFAULT 12,

    CONSTRAINT "GameStaffAttributes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameTrainingPlan" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "gameClubId" TEXT NOT NULL,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "intensity" TEXT NOT NULL DEFAULT 'NORMAL',
    "focus" TEXT NOT NULL DEFAULT 'TACTICAL',

    CONSTRAINT "GameTrainingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameTrainingSession" (
    "id" TEXT NOT NULL,
    "trainingPlanId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "loadScore" INTEGER NOT NULL DEFAULT 50,

    CONSTRAINT "GameTrainingSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameScoutingAssignment" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "targetScope" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameScoutingAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameTransferOffer" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "gamePlayerId" TEXT NOT NULL,
    "fromClubId" TEXT NOT NULL,
    "toClubId" TEXT NOT NULL,
    "feeEur" INTEGER NOT NULL,
    "installmentsEur" INTEGER NOT NULL DEFAULT 0,
    "offerType" TEXT NOT NULL DEFAULT 'PERMANENT',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameTransferOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameRelationship" (
    "id" TEXT NOT NULL,
    "fromPlayerId" TEXT NOT NULL,
    "toPlayerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "strength" INTEGER NOT NULL DEFAULT 50,

    CONSTRAINT "GameRelationship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameNews" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "gameDate" TIMESTAMP(3) NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "requiresAction" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameNews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaveTactic" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "gameClubId" TEXT NOT NULL,
    "slotIndex" INTEGER NOT NULL DEFAULT 0,
    "name" TEXT NOT NULL DEFAULT '主力战术',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "formationKey" TEXT NOT NULL DEFAULT '4-3-3',
    "inPossessionKey" TEXT NOT NULL DEFAULT '4-3-3',
    "outPossessionKey" TEXT NOT NULL DEFAULT '4-4-2',
    "mentality" TEXT NOT NULL DEFAULT 'BALANCED',
    "width" INTEGER NOT NULL DEFAULT 55,
    "passingDirectness" INTEGER NOT NULL DEFAULT 50,
    "tempo" INTEGER NOT NULL DEFAULT 55,
    "pressingIntensity" INTEGER NOT NULL DEFAULT 60,
    "defensiveLine" INTEGER NOT NULL DEFAULT 55,
    "pressingTrigger" TEXT NOT NULL DEFAULT 'MID_BLOCK',
    "transitionAttack" TEXT NOT NULL DEFAULT 'COUNTER',
    "transitionDefense" TEXT NOT NULL DEFAULT 'COUNTER_PRESS',
    "wingStrategy" TEXT NOT NULL DEFAULT 'MIXED',
    "setPieceFocus" TEXT NOT NULL DEFAULT 'BALANCED',
    "familiarity" DOUBLE PRECISION NOT NULL DEFAULT 65.0,
    "complexityScore" DOUBLE PRECISION NOT NULL DEFAULT 50.0,
    "lineupJson" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SaveTactic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaveTacticInstruction" (
    "id" TEXT NOT NULL,
    "tacticId" TEXT NOT NULL,
    "slotNumber" INTEGER NOT NULL,
    "gamePlayerId" TEXT,
    "role" TEXT NOT NULL,
    "duty" TEXT NOT NULL,
    "inPosX" DOUBLE PRECISION NOT NULL,
    "inPosY" DOUBLE PRECISION NOT NULL,
    "outPosX" DOUBLE PRECISION NOT NULL,
    "outPosY" DOUBLE PRECISION NOT NULL,
    "instructions" JSONB NOT NULL,

    CONSTRAINT "SaveTacticInstruction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaveFixture" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "seasonYear" INTEGER NOT NULL DEFAULT 2025,
    "matchday" INTEGER NOT NULL,
    "kickoffAt" TIMESTAMP(3) NOT NULL,
    "homeClubId" TEXT NOT NULL,
    "awayClubId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "homeGoals" INTEGER,
    "awayGoals" INTEGER,

    CONSTRAINT "SaveFixture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Match" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "fixtureId" TEXT NOT NULL,
    "engineVersion" TEXT NOT NULL DEFAULT '1.0.0',
    "seed" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "homeGoals" INTEGER NOT NULL DEFAULT 0,
    "awayGoals" INTEGER NOT NULL DEFAULT 0,
    "homePossession" DOUBLE PRECISION NOT NULL DEFAULT 50.0,
    "awayPossession" DOUBLE PRECISION NOT NULL DEFAULT 50.0,
    "homeXg" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "awayXg" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "statsJson" JSONB,
    "idempotencyKey" TEXT NOT NULL,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Match_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchEvent" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "minute" INTEGER NOT NULL,
    "second" INTEGER NOT NULL,
    "tick" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "teamSide" TEXT NOT NULL,
    "primaryPlayerId" TEXT,
    "secondaryPlayerId" TEXT,
    "posX" DOUBLE PRECISION,
    "posY" DOUBLE PRECISION,
    "xg" DOUBLE PRECISION,
    "description" TEXT NOT NULL,
    "payload" JSONB,

    CONSTRAINT "MatchEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchPlayerStats" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "gamePlayerId" TEXT NOT NULL,
    "teamSide" TEXT NOT NULL,
    "minutesPlayed" INTEGER NOT NULL DEFAULT 0,
    "goals" INTEGER NOT NULL DEFAULT 0,
    "assists" INTEGER NOT NULL DEFAULT 0,
    "shots" INTEGER NOT NULL DEFAULT 0,
    "shotsOnTarget" INTEGER NOT NULL DEFAULT 0,
    "xg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "xa" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "passesAttempted" INTEGER NOT NULL DEFAULT 0,
    "passesCompleted" INTEGER NOT NULL DEFAULT 0,
    "tackles" INTEGER NOT NULL DEFAULT 0,
    "interceptions" INTEGER NOT NULL DEFAULT 0,
    "saves" INTEGER NOT NULL DEFAULT 0,
    "fouls" INTEGER NOT NULL DEFAULT 0,
    "yellowCards" INTEGER NOT NULL DEFAULT 0,
    "redCards" INTEGER NOT NULL DEFAULT 0,
    "rating" DOUBLE PRECISION NOT NULL DEFAULT 6.5,
    "staminaEnd" DOUBLE PRECISION NOT NULL DEFAULT 70,
    "heatmapJson" JSONB,

    CONSTRAINT "MatchPlayerStats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeagueStanding" (
    "id" TEXT NOT NULL,
    "saveId" TEXT NOT NULL,
    "seasonYear" INTEGER NOT NULL DEFAULT 2025,
    "gameClubId" TEXT NOT NULL,
    "played" INTEGER NOT NULL DEFAULT 0,
    "won" INTEGER NOT NULL DEFAULT 0,
    "drawn" INTEGER NOT NULL DEFAULT 0,
    "lost" INTEGER NOT NULL DEFAULT 0,
    "goalsFor" INTEGER NOT NULL DEFAULT 0,
    "goalsAgainst" INTEGER NOT NULL DEFAULT 0,
    "goalDifference" INTEGER NOT NULL DEFAULT 0,
    "points" INTEGER NOT NULL DEFAULT 0,
    "form" TEXT[],

    CONSTRAINT "LeagueStanding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayerCareerHistory" (
    "id" TEXT NOT NULL,
    "gamePlayerId" TEXT NOT NULL,
    "seasonLabel" TEXT NOT NULL,
    "clubName" TEXT NOT NULL,
    "appearances" INTEGER NOT NULL DEFAULT 0,
    "goals" INTEGER NOT NULL DEFAULT 0,
    "assists" INTEGER NOT NULL DEFAULT 0,
    "avgRating" DOUBLE PRECISION NOT NULL DEFAULT 6.8,

    CONSTRAINT "PlayerCareerHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DataProvider_code_key" ON "DataProvider"("code");

-- CreateIndex
CREATE INDEX "DataSyncLog_providerId_startedAt_idx" ON "DataSyncLog"("providerId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "RealCompetition_providerId_externalId_key" ON "RealCompetition"("providerId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "RealSeason_competitionId_year_key" ON "RealSeason"("competitionId", "year");

-- CreateIndex
CREATE INDEX "RealClub_competitionId_idx" ON "RealClub"("competitionId");

-- CreateIndex
CREATE UNIQUE INDEX "RealClub_providerId_externalId_key" ON "RealClub"("providerId", "externalId");

-- CreateIndex
CREATE INDEX "RealPlayer_primaryPos_idx" ON "RealPlayer"("primaryPos");

-- CreateIndex
CREATE UNIQUE INDEX "RealPlayer_providerId_externalId_key" ON "RealPlayer"("providerId", "externalId");

-- CreateIndex
CREATE INDEX "RealSquadMembership_realClubId_isActive_idx" ON "RealSquadMembership"("realClubId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "RealSquadMembership_realClubId_realPlayerId_key" ON "RealSquadMembership"("realClubId", "realPlayerId");

-- CreateIndex
CREATE INDEX "RealFixture_seasonId_matchday_idx" ON "RealFixture"("seasonId", "matchday");

-- CreateIndex
CREATE UNIQUE INDEX "RealFixture_providerId_externalId_key" ON "RealFixture"("providerId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "RealTransfer_providerId_externalId_key" ON "RealTransfer"("providerId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "RealPlayerStatistics_realPlayerId_seasonId_key" ON "RealPlayerStatistics"("realPlayerId", "seasonId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE INDEX "SaveGame_userId_updatedAt_idx" ON "SaveGame"("userId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Manager_saveId_userId_key" ON "Manager"("saveId", "userId");

-- CreateIndex
CREATE INDEX "ManagerClub_managerId_isCurrent_idx" ON "ManagerClub"("managerId", "isCurrent");

-- CreateIndex
CREATE INDEX "SaveSnapshot_saveId_createdAt_idx" ON "SaveSnapshot"("saveId", "createdAt");

-- CreateIndex
CREATE INDEX "SaveEvent_saveId_gameDate_idx" ON "SaveEvent"("saveId", "gameDate");

-- CreateIndex
CREATE INDEX "GameClub_saveId_idx" ON "GameClub"("saveId");

-- CreateIndex
CREATE UNIQUE INDEX "GameClub_saveId_realClubId_key" ON "GameClub"("saveId", "realClubId");

-- CreateIndex
CREATE UNIQUE INDEX "GameClubFinances_gameClubId_key" ON "GameClubFinances"("gameClubId");

-- CreateIndex
CREATE INDEX "GamePlayer_saveId_gameClubId_squadUnit_idx" ON "GamePlayer"("saveId", "gameClubId", "squadUnit");

-- CreateIndex
CREATE INDEX "GamePlayer_saveId_primaryPos_idx" ON "GamePlayer"("saveId", "primaryPos");

-- CreateIndex
CREATE UNIQUE INDEX "GamePlayerAttributes_gamePlayerId_key" ON "GamePlayerAttributes"("gamePlayerId");

-- CreateIndex
CREATE UNIQUE INDEX "GamePlayerDevelopment_gamePlayerId_key" ON "GamePlayerDevelopment"("gamePlayerId");

-- CreateIndex
CREATE UNIQUE INDEX "GamePlayerCondition_gamePlayerId_key" ON "GamePlayerCondition"("gamePlayerId");

-- CreateIndex
CREATE INDEX "GamePlayerInjury_gamePlayerId_isActive_idx" ON "GamePlayerInjury"("gamePlayerId", "isActive");

-- CreateIndex
CREATE INDEX "GameContract_gamePlayerId_isActive_idx" ON "GameContract"("gamePlayerId", "isActive");

-- CreateIndex
CREATE INDEX "GameStaff_saveId_gameClubId_idx" ON "GameStaff"("saveId", "gameClubId");

-- CreateIndex
CREATE UNIQUE INDEX "GameStaffAttributes_gameStaffId_key" ON "GameStaffAttributes"("gameStaffId");

-- CreateIndex
CREATE INDEX "GameTrainingPlan_saveId_gameClubId_idx" ON "GameTrainingPlan"("saveId", "gameClubId");

-- CreateIndex
CREATE INDEX "GameNews_saveId_gameDate_idx" ON "GameNews"("saveId", "gameDate");

-- CreateIndex
CREATE INDEX "SaveTactic_saveId_gameClubId_isActive_idx" ON "SaveTactic"("saveId", "gameClubId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "SaveTactic_saveId_gameClubId_slotIndex_key" ON "SaveTactic"("saveId", "gameClubId", "slotIndex");

-- CreateIndex
CREATE UNIQUE INDEX "SaveTacticInstruction_tacticId_slotNumber_key" ON "SaveTacticInstruction"("tacticId", "slotNumber");

-- CreateIndex
CREATE INDEX "SaveFixture_saveId_matchday_idx" ON "SaveFixture"("saveId", "matchday");

-- CreateIndex
CREATE INDEX "SaveFixture_saveId_kickoffAt_idx" ON "SaveFixture"("saveId", "kickoffAt");

-- CreateIndex
CREATE UNIQUE INDEX "Match_fixtureId_key" ON "Match"("fixtureId");

-- CreateIndex
CREATE UNIQUE INDEX "Match_idempotencyKey_key" ON "Match"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Match_saveId_status_idx" ON "Match"("saveId", "status");

-- CreateIndex
CREATE INDEX "MatchEvent_matchId_sequence_idx" ON "MatchEvent"("matchId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "MatchPlayerStats_matchId_gamePlayerId_key" ON "MatchPlayerStats"("matchId", "gamePlayerId");

-- CreateIndex
CREATE INDEX "LeagueStanding_saveId_seasonYear_points_goalDifference_idx" ON "LeagueStanding"("saveId", "seasonYear", "points", "goalDifference");

-- CreateIndex
CREATE UNIQUE INDEX "LeagueStanding_saveId_seasonYear_gameClubId_key" ON "LeagueStanding"("saveId", "seasonYear", "gameClubId");

-- AddForeignKey
ALTER TABLE "DataSyncLog" ADD CONSTRAINT "DataSyncLog_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "DataProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealCompetition" ADD CONSTRAINT "RealCompetition_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "DataProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealSeason" ADD CONSTRAINT "RealSeason_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "RealCompetition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealClub" ADD CONSTRAINT "RealClub_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "DataProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealClub" ADD CONSTRAINT "RealClub_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "RealCompetition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealPlayer" ADD CONSTRAINT "RealPlayer_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "DataProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealSquadMembership" ADD CONSTRAINT "RealSquadMembership_realClubId_fkey" FOREIGN KEY ("realClubId") REFERENCES "RealClub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealSquadMembership" ADD CONSTRAINT "RealSquadMembership_realPlayerId_fkey" FOREIGN KEY ("realPlayerId") REFERENCES "RealPlayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealFixture" ADD CONSTRAINT "RealFixture_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "DataProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealFixture" ADD CONSTRAINT "RealFixture_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "RealSeason"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealFixture" ADD CONSTRAINT "RealFixture_homeClubId_fkey" FOREIGN KEY ("homeClubId") REFERENCES "RealClub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealFixture" ADD CONSTRAINT "RealFixture_awayClubId_fkey" FOREIGN KEY ("awayClubId") REFERENCES "RealClub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealTransfer" ADD CONSTRAINT "RealTransfer_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "DataProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealTransfer" ADD CONSTRAINT "RealTransfer_realPlayerId_fkey" FOREIGN KEY ("realPlayerId") REFERENCES "RealPlayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealPlayerStatistics" ADD CONSTRAINT "RealPlayerStatistics_realPlayerId_fkey" FOREIGN KEY ("realPlayerId") REFERENCES "RealPlayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealPlayerStatistics" ADD CONSTRAINT "RealPlayerStatistics_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "RealSeason"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaveGame" ADD CONSTRAINT "SaveGame_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Manager" ADD CONSTRAINT "Manager_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Manager" ADD CONSTRAINT "Manager_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManagerClub" ADD CONSTRAINT "ManagerClub_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "Manager"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManagerClub" ADD CONSTRAINT "ManagerClub_gameClubId_fkey" FOREIGN KEY ("gameClubId") REFERENCES "GameClub"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaveSnapshot" ADD CONSTRAINT "SaveSnapshot_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaveEvent" ADD CONSTRAINT "SaveEvent_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameClub" ADD CONSTRAINT "GameClub_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameClub" ADD CONSTRAINT "GameClub_realClubId_fkey" FOREIGN KEY ("realClubId") REFERENCES "RealClub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameClubFinances" ADD CONSTRAINT "GameClubFinances_gameClubId_fkey" FOREIGN KEY ("gameClubId") REFERENCES "GameClub"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GamePlayer" ADD CONSTRAINT "GamePlayer_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GamePlayer" ADD CONSTRAINT "GamePlayer_realPlayerId_fkey" FOREIGN KEY ("realPlayerId") REFERENCES "RealPlayer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GamePlayer" ADD CONSTRAINT "GamePlayer_gameClubId_fkey" FOREIGN KEY ("gameClubId") REFERENCES "GameClub"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GamePlayerAttributes" ADD CONSTRAINT "GamePlayerAttributes_gamePlayerId_fkey" FOREIGN KEY ("gamePlayerId") REFERENCES "GamePlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GamePlayerDevelopment" ADD CONSTRAINT "GamePlayerDevelopment_gamePlayerId_fkey" FOREIGN KEY ("gamePlayerId") REFERENCES "GamePlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GamePlayerCondition" ADD CONSTRAINT "GamePlayerCondition_gamePlayerId_fkey" FOREIGN KEY ("gamePlayerId") REFERENCES "GamePlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GamePlayerInjury" ADD CONSTRAINT "GamePlayerInjury_gamePlayerId_fkey" FOREIGN KEY ("gamePlayerId") REFERENCES "GamePlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameContract" ADD CONSTRAINT "GameContract_gamePlayerId_fkey" FOREIGN KEY ("gamePlayerId") REFERENCES "GamePlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameStaff" ADD CONSTRAINT "GameStaff_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameStaff" ADD CONSTRAINT "GameStaff_gameClubId_fkey" FOREIGN KEY ("gameClubId") REFERENCES "GameClub"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameStaffAttributes" ADD CONSTRAINT "GameStaffAttributes_gameStaffId_fkey" FOREIGN KEY ("gameStaffId") REFERENCES "GameStaff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameTrainingPlan" ADD CONSTRAINT "GameTrainingPlan_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameTrainingPlan" ADD CONSTRAINT "GameTrainingPlan_gameClubId_fkey" FOREIGN KEY ("gameClubId") REFERENCES "GameClub"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameTrainingSession" ADD CONSTRAINT "GameTrainingSession_trainingPlanId_fkey" FOREIGN KEY ("trainingPlanId") REFERENCES "GameTrainingPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameScoutingAssignment" ADD CONSTRAINT "GameScoutingAssignment_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameTransferOffer" ADD CONSTRAINT "GameTransferOffer_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameRelationship" ADD CONSTRAINT "GameRelationship_fromPlayerId_fkey" FOREIGN KEY ("fromPlayerId") REFERENCES "GamePlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameRelationship" ADD CONSTRAINT "GameRelationship_toPlayerId_fkey" FOREIGN KEY ("toPlayerId") REFERENCES "GamePlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameNews" ADD CONSTRAINT "GameNews_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaveTactic" ADD CONSTRAINT "SaveTactic_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaveTactic" ADD CONSTRAINT "SaveTactic_gameClubId_fkey" FOREIGN KEY ("gameClubId") REFERENCES "GameClub"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaveTacticInstruction" ADD CONSTRAINT "SaveTacticInstruction_tacticId_fkey" FOREIGN KEY ("tacticId") REFERENCES "SaveTactic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaveFixture" ADD CONSTRAINT "SaveFixture_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaveFixture" ADD CONSTRAINT "SaveFixture_homeClubId_fkey" FOREIGN KEY ("homeClubId") REFERENCES "GameClub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaveFixture" ADD CONSTRAINT "SaveFixture_awayClubId_fkey" FOREIGN KEY ("awayClubId") REFERENCES "GameClub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "SaveFixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchEvent" ADD CONSTRAINT "MatchEvent_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchPlayerStats" ADD CONSTRAINT "MatchPlayerStats_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchPlayerStats" ADD CONSTRAINT "MatchPlayerStats_gamePlayerId_fkey" FOREIGN KEY ("gamePlayerId") REFERENCES "GamePlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeagueStanding" ADD CONSTRAINT "LeagueStanding_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "SaveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeagueStanding" ADD CONSTRAINT "LeagueStanding_gameClubId_fkey" FOREIGN KEY ("gameClubId") REFERENCES "GameClub"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerCareerHistory" ADD CONSTRAINT "PlayerCareerHistory_gamePlayerId_fkey" FOREIGN KEY ("gamePlayerId") REFERENCES "GamePlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
