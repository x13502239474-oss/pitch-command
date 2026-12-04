import type { PrismaClient } from '@prisma/client';
import type { MatchResultSummary } from '@pitch-command/shared';

export interface PressOption {
  id: string;
  tone: 'PRAISE' | 'CALM' | 'DEMANDING' | 'DEFIANT';
  toneLabel: string;
  text: string;
  moraleDelta: number;
  boardDelta: number;
  fanDelta: number;
  headlineQuote: string;
}

export interface PressQuestion {
  id: string;
  journalist: string;
  outlet: string;
  question: string;
  options: PressOption[];
}

function makeHandle(name: string): string {
  const clean = name.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return `@${clean.slice(0, 14) || 'footballer'}`;
}

/**
 * Seeds authentic FC26/27-style pre-season social feed posts when a new save starts
 * (or backfills existing saves that don't have social posts yet).
 */
export async function ensureInitialSocialFeed(prisma: PrismaClient, saveId: string) {
  const count = await prisma.socialPost.count({ where: { saveId } });
  if (count > 0) return;

  const save = await prisma.saveGame.findUnique({
    where: { id: saveId },
    include: {
      managers: true,
      clubs: {
        where: { isUserControlled: true },
        include: {
          players: { orderBy: { currentAbility: 'desc' }, take: 5 },
        },
      },
    },
  });
  if (!save || !save.clubs[0]) return;
  const club = save.clubs[0];
  const managerName = save.managers[0]?.name ?? '新任主帅';
  const star1 = club.players[0];
  const star2 = club.players[1];
  const star3 = club.players[2];

  // 1. Club Official Welcome Post
  await prisma.socialPost.create({
    data: {
      saveId,
      gameDate: save.currentDate,
      authorType: 'CLUB',
      authorName: `${club.nameZh} 官方`,
      authorHandle: `@${club.tla.toLowerCase()}_official`,
      authorAvatar: {
        tla: club.tla,
        primaryColor: club.primaryColor,
        secondaryColor: club.secondaryColor,
        verified: true,
      },
      category: 'TRAINING',
      content: `官方公告：欢迎 ${managerName} 正式执掌 ${club.nameZh} 教鞭！新赛季英超征程即将开启，全队已在训练基地完成首次战术合练。#${club.tla} #英超新赛季`,
      mediaCardJson: {
        type: 'CLUB_BANNER',
        title: `新帅上任 · ${managerName}`,
        subtitle: `${club.nameZh} · ${save.seasonLabel} 赛季目标：${club.boardObjective}`,
        primaryColor: club.primaryColor,
        secondaryColor: club.secondaryColor,
        tla: club.tla,
      },
      likesCount: 48200,
      repostsCount: 9410,
      comments: {
        create: [
          ...(star1
            ? [
                {
                  authorType: 'PLAYER',
                  authorName: star1.nameZh || star1.name,
                  authorHandle: makeHandle(star1.name),
                  authorPlayerId: star1.id,
                  content: '迫不及待想在新战术体系下踢球了！新赛季全力以赴 💪⚽',
                  likesCount: 12400,
                },
              ]
            : []),
          {
            authorType: 'FAN',
            authorName: `${club.nameZh}死忠看台`,
            authorHandle: `@${club.tla.toLowerCase()}_ultras`,
            content: '这个赛季必须拿出硬实力！期待揭幕战主场拿下三分！',
            likesCount: 1850,
          },
        ],
      },
    },
  });

  // 2. Fabrizio-style Journalist Preview Post
  await prisma.socialPost.create({
    data: {
      saveId,
      gameDate: save.currentDate,
      authorType: 'JOURNALIST',
      authorName: '罗马诺 · 转会快讯',
      authorHandle: '@FabrizioInsider',
      authorAvatar: { verified: true, primaryColor: '#0284c7', secondaryColor: '#ffffff', tla: 'HWG' },
      category: 'RUMOR',
      content: `独家动态 🚨 ${club.nameZh} 董事会已为 ${managerName} 批准新赛季转会预算。据悉俱乐部正在重点评估阵容深度，不排除在夏窗关闭前出手补强关键位置。Here we go 即将开启？👀`,
      likesCount: 62500,
      repostsCount: 14200,
      comments: {
        create: [
          {
            authorType: 'JOURNALIST',
            authorName: '英超战术观察室',
            authorHandle: '@EPL_TacticsLab',
            content: `从阵容配置来看，${club.nameZh} 拥有 ${star1 ? (star1.nameZh || star1.name) : '顶级核心'} 压阵，控球与压迫节奏将是本赛季成败关键。`,
            likesCount: 3420,
          },
        ],
      },
    },
  });

  // 3. Star Player Training Post + Teammate Banter
  if (star1) {
    await prisma.socialPost.create({
      data: {
        saveId,
        gameDate: save.currentDate,
        authorType: 'PLAYER',
        authorName: star1.nameZh || star1.name,
        authorHandle: makeHandle(star1.name),
        authorAvatar: {
          verified: true,
          tla: club.tla,
          primaryColor: club.primaryColor,
          secondaryColor: club.secondaryColor,
          shirtNumber: star1.shirtNumber ?? 10,
        },
        authorPlayerId: star1.id,
        category: 'TRAINING',
        content: `季前最后一堂高强度战术课结束！新教练的跑位要求很细致，全队状态拉满，揭幕战见！🔥🏟️ #${club.tla}`,
        likesCount: 91300,
        repostsCount: 11200,
        comments: {
          create: [
            ...(star2
              ? [
                  {
                    authorType: 'PLAYER',
                    authorName: star2.nameZh || star2.name,
                    authorHandle: makeHandle(star2.name),
                    authorPlayerId: star2.id,
                    content: '今天分组对抗你那脚射门太离谱了兄弟 😂🔥',
                    likesCount: 18900,
                  },
                ]
              : []),
            ...(star3
              ? [
                  {
                    authorType: 'PLAYER',
                    authorName: star3.nameZh || star3.name,
                    authorHandle: makeHandle(star3.name),
                    authorPlayerId: star3.id,
                    content: '周末比赛记得把球传给我 👀',
                    likesCount: 9600,
                  },
                ]
              : []),
          ],
        },
      },
    });
  }
}

/**
 * Generates authentic post-match social posts (club graphic, MOTM player post with teammate replies,
 * journalist xG analysis) AND a 3-question interactive Post-Match Press Conference based strictly
 * on actual match stats & events from PostgreSQL.
 */
export async function generatePostMatchSocialAndPress(
  prisma: PrismaClient,
  saveId: string,
  matchId: string,
  summary: MatchResultSummary
) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      fixture: { include: { homeClub: true, awayClub: true } },
    },
  });
  if (!match) return;

  const { homeClub, awayClub, matchday, kickoffAt } = match.fixture;
  const userIsHome = homeClub.isUserControlled;
  const userIsAway = awayClub.isUserControlled;
  if (!userIsHome && !userIsAway) return;

  const userClub = userIsHome ? homeClub : awayClub;
  const oppClub = userIsHome ? awayClub : homeClub;
  const userGoals = userIsHome ? summary.homeGoals : summary.awayGoals;
  const oppGoals = userIsHome ? summary.awayGoals : summary.homeGoals;
  const userXg = userIsHome ? summary.stats.home.xg : summary.stats.away.xg;
  const oppXg = userIsHome ? summary.stats.away.xg : summary.stats.home.xg;
  const userPoss = userIsHome ? summary.stats.home.possessionPct : summary.stats.away.possessionPct;
  const userSide = userIsHome ? 'HOME' : 'AWAY';

  const resultType: 'WIN' | 'DRAW' | 'LOSS' =
    userGoals > oppGoals ? 'WIN' : userGoals === oppGoals ? 'DRAW' : 'LOSS';

  const userPlayerStats = summary.playerStats
    .filter((p) => p.side === userSide)
    .sort((a, b) => b.rating - a.rating);
  const motm = userPlayerStats[0];
  const secondStar = userPlayerStats[1];
  const scorer = userPlayerStats.find((p) => p.goals > 0) ?? motm;

  // 1. Club Official Full-Time Result Graphic Post
  const ftHeadline =
    resultType === 'WIN'
      ? `全场比赛结束！我们在英超第 ${matchday} 轮 ${summary.homeGoals}-${summary.awayGoals} 力克 ${oppClub.nameZh}，全取三分！🔥`
      : resultType === 'DRAW'
      ? `英超第 ${matchday} 轮战罢，我们与 ${oppClub.nameZh} ${summary.homeGoals}-${summary.awayGoals} 握手言和，各取一分。`
      : `全场比赛结束。英超第 ${matchday} 轮 ${summary.homeGoals}-${summary.awayGoals} 不敌 ${oppClub.nameZh}，球队将认真复盘尽快反弹。`;

  await prisma.socialPost.create({
    data: {
      saveId,
      gameDate: kickoffAt,
      authorType: 'CLUB',
      authorName: `${userClub.nameZh} 官方`,
      authorHandle: `@${userClub.tla.toLowerCase()}_official`,
      authorAvatar: {
        tla: userClub.tla,
        primaryColor: userClub.primaryColor,
        secondaryColor: userClub.secondaryColor,
        verified: true,
      },
      category: 'MATCH_REACTION',
      content: `${ftHeadline} #${userClub.tla} #${homeClub.tla}${awayClub.tla}`,
      mediaCardJson: {
        type: 'MATCH_SCORE',
        matchday,
        homeName: homeClub.nameZh,
        homeTla: homeClub.tla,
        homeColor: homeClub.primaryColor,
        homeGoals: summary.homeGoals,
        homeXg: Number(summary.stats.home.xg.toFixed(2)),
        awayName: awayClub.nameZh,
        awayTla: awayClub.tla,
        awayColor: awayClub.primaryColor,
        awayGoals: summary.awayGoals,
        awayXg: Number(summary.stats.away.xg.toFixed(2)),
        possessionHome: summary.stats.home.possessionPct,
      },
      likesCount: resultType === 'WIN' ? 84200 : resultType === 'DRAW' ? 31500 : 18900,
      repostsCount: resultType === 'WIN' ? 19400 : 5200,
      comments: {
        create: [
          {
            authorType: 'FAN',
            authorName: `${userClub.nameZh}铁杆球迷`,
            authorHandle: `@${userClub.tla.toLowerCase()}_fan99`,
            content:
              resultType === 'WIN'
                ? `主教练今天临场调度太顶了！${motm ? `${motm.name} 评分 ${motm.rating} 全场最佳实至名归！` : ''}`
                : resultType === 'DRAW'
                ? `控球率 ${userPoss}% 但门前效率还能再提高，下场必须拿下！`
                : `防线今天给对手太多空间了，希望主教练赛后采访能给出明确调整方案。`,
            likesCount: 2840,
          },
        ],
      },
    },
  });

  // 2. Player Post (MOTM / Scorer) with Teammate Interaction!
  if (scorer) {
    const playerMsg =
      resultType === 'WIN'
        ? scorer.goals > 0
          ? `主场氛围太震撼了！打进 ${scorer.goals} 球帮助球队拿下关键胜利，感谢队友的默契配合和每一位球迷的呐喊！⚽🔥 #${userClub.tla}`
          : `全队拼到最后一秒的胜利！拿到 ${scorer.rating.toFixed(1)} 分离不开兄弟们的防守覆盖，继续连胜脚步！💪`
        : resultType === 'DRAW'
        ? `客战硬仗拿到 1 分，我们创造出了 ${userXg.toFixed(2)} xG 的机会，下轮一定把机会转化为胜利！`
        : `今天的结果让所有支持我们的球迷失望了。没有借口，回到训练场加倍努力，下场比赛证明自己。`;

    await prisma.socialPost.create({
      data: {
        saveId,
        gameDate: kickoffAt,
        authorType: 'PLAYER',
        authorName: scorer.name,
        authorHandle: makeHandle(scorer.name),
        authorAvatar: {
          verified: true,
          tla: userClub.tla,
          primaryColor: userClub.primaryColor,
          secondaryColor: userClub.secondaryColor,
          shirtNumber: scorer.shirtNumber,
        },
        authorPlayerId: scorer.playerId,
        category: 'MATCH_REACTION',
        content: playerMsg,
        mediaCardJson: {
          type: 'PLAYER_MOTM',
          playerName: scorer.name,
          shirtNumber: scorer.shirtNumber,
          position: scorer.position,
          rating: scorer.rating,
          goals: scorer.goals,
          assists: scorer.assists,
          shots: scorer.shots,
          primaryColor: userClub.primaryColor,
          tla: userClub.tla,
        },
        likesCount: resultType === 'WIN' ? 128000 : 45000,
        repostsCount: resultType === 'WIN' ? 22100 : 4300,
        comments: {
          create: [
            ...(secondStar && secondStar.playerId !== scorer.playerId
              ? [
                  {
                    authorType: 'PLAYER',
                    authorName: secondStar.name,
                    authorHandle: makeHandle(secondStar.name),
                    authorPlayerId: secondStar.playerId,
                    content:
                      resultType === 'WIN'
                        ? '太强了兄弟！下场继续保持这个火力 🔥👏'
                        : '昂起头来，我们一起扛过去 💪',
                    likesCount: 24500,
                  },
                ]
              : []),
            {
              authorType: 'FAN',
              authorName: '英超前线速递',
              authorHandle: '@PL_Matchday',
              content: `本场数据：${scorer.name} 贡献 ${scorer.goals} 球 ${scorer.assists} 助，赛后评分 ${scorer.rating.toFixed(1)}！`,
              likesCount: 4120,
            },
          ],
        },
      },
    });
  }

  // 3. Tactical Journalist Post
  await prisma.socialPost.create({
    data: {
      saveId,
      gameDate: kickoffAt,
      authorType: 'JOURNALIST',
      authorName: '天空体育 · 战术复盘',
      authorHandle: '@SkyTacticsDesk',
      authorAvatar: { verified: true, primaryColor: '#dc2626', secondaryColor: '#ffffff', tla: 'SKY' },
      category: 'MATCH_REACTION',
      content: `📊 第 ${matchday} 轮赛后深度数据：${homeClub.nameZh} ${summary.homeGoals}-${summary.awayGoals} ${awayClub.nameZh}。xG 预期进球 ${summary.stats.home.xg.toFixed(2)} vs ${summary.stats.away.xg.toFixed(2)}，射门 ${summary.stats.home.shots} vs ${summary.stats.away.shots}，控球率 ${summary.stats.home.possessionPct}% : ${summary.stats.away.possessionPct}%。${userXg > oppXg + 0.5 && resultType !== 'WIN' ? `${userClub.nameZh} 场面占优却未能转化为胜果，终结效率值得关注。` : `${userClub.nameZh} 的战术执行度令人印象深刻。`}`,
      likesCount: 36400,
      repostsCount: 6820,
    },
  });

  // 4. Create Interactive 3-Question Post-Match Press Conference!
  const questions: PressQuestion[] = [
    {
      id: 'q1-result',
      journalist: '詹姆斯·奥利',
      outlet: 'BBC 体育',
      question:
        resultType === 'WIN'
          ? `祝贺你以 ${userGoals}-${oppGoals} 击败 ${oppClub.nameZh}！你认为今天球队赢下比赛最关键的战术因素是什么？`
          : resultType === 'DRAW'
          ? `与 ${oppClub.nameZh} 战成 ${userGoals}-${oppGoals} 平局，全队控球率达到 ${userPoss}%，你对这个结果满意吗？`
          : `球队今天 ${userGoals}-${oppGoals} 输给了 ${oppClub.nameZh}，外界开始质疑你的防线与压迫布置，你如何回应？`,
      options: [
        {
          id: 'opt-praise',
          tone: 'PRAISE',
          toneLabel: '盛赞全队执行力',
          text: '小伙子们完美执行了赛前部署，从第一分钟到最后一分钟都展现了极强的凝聚力，功劳属于更衣室每个人。',
          moraleDelta: 5,
          boardDelta: 2,
          fanDelta: 3,
          headlineQuote: `「功劳属于更衣室的每一个人，球队展现了顶级凝聚力！」`,
        },
        {
          id: 'opt-calm',
          tone: 'CALM',
          toneLabel: '冷静分析数据',
          text: `我们创造了 ${userXg.toFixed(2)} 的预期进球，整体方向是对的，但在攻守转换的细节上还有提升空间。`,
          moraleDelta: 2,
          boardDelta: 4,
          fanDelta: 1,
          headlineQuote: `「整体战术方向正确，但攻守转换细节仍有打磨空间。」`,
        },
        {
          id: 'opt-demand',
          tone: 'DEMANDING',
          toneLabel: '敲打球队提要求',
          text: '我们绝不能满足于此。想要在英超竞争最高荣誉，全队必须在专注度和门前效率上拿出更高标准。',
          moraleDelta: resultType === 'LOSS' ? 3 : -2,
          boardDelta: 3,
          fanDelta: 4,
          headlineQuote: `「绝不满足于现状！英超容不得半点松懈！」`,
        },
      ],
    },
    {
      id: 'q2-player',
      journalist: '梅丽莎·雷迪',
      outlet: '天空体育',
      question: motm
        ? `${motm.name} 今天拿到全场最高的 ${motm.rating.toFixed(1)} 分（${motm.goals}球${motm.assists}助），你如何评价他今天的表现？`
        : '你对今天核心球员在关键时刻的表现怎么看？',
      options: [
        {
          id: 'opt-star-praise',
          tone: 'PRAISE',
          toneLabel: '公开重点表扬',
          text: `${motm?.name ?? '核心球员'} 就是世界级水准！他在训练中极其刻苦，今天的表现完全配得上所有掌声。`,
          moraleDelta: 6,
          boardDelta: 1,
          fanDelta: 4,
          headlineQuote: `「${motm?.name ?? '他'} 是世界级水准，配得上所有掌声！」`,
        },
        {
          id: 'opt-team-first',
          tone: 'CALM',
          toneLabel: '强调团队配合',
          text: '个人数据固然亮眼，但更让我高兴的是全队无球跑动为他拉开了空间，这是团队足球的胜利。',
          moraleDelta: 4,
          boardDelta: 3,
          fanDelta: 2,
          headlineQuote: `「个人闪耀源于团队无球跑动，这就是我们要踢的整体足球。」`,
        },
        {
          id: 'opt-protect',
          tone: 'DEFIANT',
          toneLabel: '为球员降温减压',
          text: '媒体不要过度捧杀他，他很年轻，需要脚踏实地保持稳定，而不是活在热搜里。',
          moraleDelta: 1,
          boardDelta: 4,
          fanDelta: 2,
          headlineQuote: `「请不要过度捧杀球员，保持稳定比上热搜更重要。」`,
        },
      ],
    },
    {
      id: 'q3-future',
      journalist: '大卫·奥恩斯坦',
      outlet: 'The Athletic',
      question: `英超赛程密集，接下来一轮比赛球队在体能轮换和转会/阵容策略上会有什么调整？`,
      options: [
        {
          id: 'opt-trust-squad',
          tone: 'PRAISE',
          toneLabel: '力挺现有阵容',
          text: '我完全信任更衣室里的每一位球员，替补席和青训小将随时准备好挺身而出。',
          moraleDelta: 4,
          boardDelta: 3,
          fanDelta: 2,
          headlineQuote: `「我完全信任现有阵容，青训与替补席随时可以扛起大旗。」`,
        },
        {
          id: 'opt-ambitious',
          tone: 'DEFIANT',
          toneLabel: '向争冠/目标宣战',
          text: `无论对手是谁，${userClub.nameZh} 都会坚持自己的足球哲学，每场必争三分！`,
          moraleDelta: 3,
          boardDelta: 2,
          fanDelta: 6,
          headlineQuote: `「无论对手是谁，${userClub.nameZh} 坚持自己的哲学，每场必争三分！」`,
        },
        {
          id: 'opt-pragmatic',
          tone: 'CALM',
          toneLabel: '务实备战轮换',
          text: '我们会结合医疗团队的体能负荷数据科学轮换，确保球队在整个漫长赛季保持竞争力。',
          moraleDelta: 2,
          boardDelta: 5,
          fanDelta: 1,
          headlineQuote: `「科学轮换与体能管理，将是决定英超漫长赛季的关键。」`,
        },
      ],
    },
  ];

  await prisma.pressConference.upsert({
    where: { matchId },
    update: {},
    create: {
      saveId,
      matchId,
      gameDate: kickoffAt,
      status: 'PENDING',
      matchSummary: `英超第 ${matchday} 轮 · ${homeClub.nameZh} ${summary.homeGoals} - ${summary.awayGoals} ${awayClub.nameZh}`,
      questionsJson: questions as unknown as object,
    },
  });
}

/**
 * Submits user answers to a Post-Match Press Conference, applies real morale/board/fan impacts,
 * and publishes a Breaking Press Quote post to the social feed with player/fan reactions!
 */
export async function submitPressConferenceAnswers(
  prisma: PrismaClient,
  saveId: string,
  pressId: string,
  chosenOptionIds: Record<string, string>
) {
  const conf = await prisma.pressConference.findFirstOrThrow({
    where: { id: pressId, saveId },
  });
  if (conf.status === 'COMPLETED') {
    throw new Error('该场赛后新闻发布会已完成。');
  }

  const save = await prisma.saveGame.findUniqueOrThrow({
    where: { id: saveId },
    include: {
      managers: true,
      clubs: { where: { isUserControlled: true } },
    },
  });
  const club = save.clubs[0];
  const managerName = save.managers[0]?.name ?? '主教练';
  const questions = conf.questionsJson as unknown as PressQuestion[];

  let totalMorale = 0;
  let totalBoard = 0;
  let totalFan = 0;
  const quotes: string[] = [];

  for (const q of questions) {
    const picked = q.options.find((o) => o.id === chosenOptionIds[q.id]) ?? q.options[0];
    if (!picked) continue;
    totalMorale += picked.moraleDelta;
    totalBoard += picked.boardDelta;
    totalFan += picked.fanDelta;
    quotes.push(picked.headlineQuote);
  }

  await prisma.$transaction(async (tx) => {
    await tx.pressConference.update({
      where: { id: pressId },
      data: {
        status: 'COMPLETED',
        answersJson: chosenOptionIds as unknown as object,
      },
    });

    if (club) {
      await tx.gameClub.update({
        where: { id: club.id },
        data: {
          boardConfidence: Math.max(10, Math.min(100, club.boardConfidence + totalBoard)),
          fanSatisfaction: Math.max(10, Math.min(100, club.fanSatisfaction + totalFan)),
        },
      });

      const players = await tx.gamePlayer.findMany({
        where: { saveId, gameClubId: club.id },
        include: { condition: true },
      });
      for (const p of players) {
        if (!p.condition) continue;
        await tx.gamePlayerCondition.update({
          where: { id: p.condition.id },
          data: {
            morale: Math.max(20, Math.min(100, p.condition.morale + totalMorale)),
          },
        });
      }

      // Publish breaking press quote post to Social Feed!
      await tx.socialPost.create({
        data: {
          saveId,
          gameDate: conf.gameDate,
          authorType: 'JOURNALIST',
          authorName: 'BBC 赛后直击',
          authorHandle: '@BBCSportLive',
          authorAvatar: { verified: true, primaryColor: '#eab308', secondaryColor: '#0f172a', tla: 'BBC' },
          category: 'PRESS_QUOTE',
          content: `🎙️ ${club.nameZh} 主帅 ${managerName} 赛后发布会金句：\n${quotes[0] ?? ''}\n${quotes[1] ?? ''}\n（发布会效果：全队士气 ${totalMorale >= 0 ? `+${totalMorale}` : totalMorale}，董事会信任 ${totalBoard >= 0 ? `+${totalBoard}` : totalBoard}，球迷满意度 ${totalFan >= 0 ? `+${totalFan}` : totalFan}）`,
          mediaCardJson: {
            type: 'PRESS_QUOTE',
            managerName,
            clubName: club.nameZh,
            tla: club.tla,
            primaryColor: club.primaryColor,
            quote: quotes[0] ?? '',
            matchSummary: conf.matchSummary,
          },
          likesCount: 54300,
          repostsCount: 12900,
          comments: {
            create: [
              {
                authorType: 'FAN',
                authorName: `${club.nameZh}战术板`,
                authorHandle: `@${club.tla.toLowerCase()}_daily`,
                content:
                  totalFan >= 6
                    ? '主教练这番话说到球迷心坎里了！这才是豪门主帅的气场！🔥'
                    : '听起来很务实，希望下一场比赛场上能兑现承诺。',
                likesCount: 3180,
              },
            ],
          },
        },
      });
    }
  });

  return {
    ok: true,
    effects: {
      moraleDelta: totalMorale,
      boardDelta: totalBoard,
      fanDelta: totalFan,
    },
  };
}
