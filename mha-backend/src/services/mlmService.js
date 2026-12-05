import prisma from '../config/db.js';
import {
  FUND_TIERS,
  LEVEL_COMMISSION_RATES,
  LIFE_TIME_REWARDS,
  PAYOUT_DEDUCTION_PERCENT,
  SALARY_RANKS,
  UNIT_VALUE_INR,
} from '../config/constants.js';

export function getRateForLevel(level) {
  const match = LEVEL_COMMISSION_RATES.find(
    (item) => level >= item.minLevel && level <= item.maxLevel
  );
  return match ? match.rate : 0;
}

/**
 * Awards units (₹5,000 = 1 unit, remainder carries forward) and distributes
 * 25-level referral commissions upon order payment/completion.
 */
export async function processOrderMlmRewards({ userId, orderId, orderTotal }) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { unitsAwarded: 0 };

  const totalWithCarry = Number(user.carryForward) + Number(orderTotal);
  const unitsAwarded = Math.floor(totalWithCarry / UNIT_VALUE_INR);
  const newCarryForward = totalWithCarry % UNIT_VALUE_INR;

  await prisma.user.update({
    where: { id: userId },
    data: { carryForward: newCarryForward },
  });

  if (unitsAwarded > 0) {
    const existingCount = await prisma.memberUnit.count({ where: { userId } });
    const unitRows = Array.from({ length: unitsAwarded }, (_, idx) => ({
      userId,
      unitNumber: existingCount + idx + 1,
      maxCap: UNIT_VALUE_INR,
    }));
    await prisma.memberUnit.createMany({ data: unitRows });
  }

  // Distribute up to 25 levels of referral commissions
  let currentReferrerId = user.referredById;
  for (let level = 1; level <= 25 && currentReferrerId; level++) {
    const rate = getRateForLevel(level);
    if (rate > 0) {
      const commissionAmount = Number(((Number(orderTotal) * rate) / 100).toFixed(2));
      if (commissionAmount > 0) {
        await prisma.commission.create({
          data: {
            userId: currentReferrerId,
            sourceUserId: userId,
            orderId,
            level,
            ratePercent: rate,
            amount: commissionAmount,
            status: 'Eligible',
          },
        });
        await prisma.financialLedger.create({
          data: {
            userId: currentReferrerId,
            entryTitle: `Level ${level} commission from order #${orderId}`,
            type: 'Credit',
            category: 'LevelCommission',
            amount: commissionAmount,
            status: 'Eligible',
            referenceId: String(orderId),
          },
        });
      }
    }
    const parent = await prisma.user.findUnique({
      where: { id: currentReferrerId },
      select: { referredById: true },
    });
    currentReferrerId = parent?.referredById || null;
  }

  return { unitsAwarded, newCarryForward };
}

export function calculatePayoutBreakdown(requestedAmount) {
  const req = Number(requestedAmount);
  const deduction = Number(((req * PAYOUT_DEDUCTION_PERCENT) / 100).toFixed(2));
  const net = Number((req - deduction).toFixed(2));
  return { requestedAmount: req, deductionAmount: deduction, netAmount: net };
}

function getMonthRange(monthStr) {
  const now = new Date();
  const target = monthStr && /^\d{4}-\d{2}$/.test(monthStr)
    ? monthStr
    : `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const [y, m] = target.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(y, m, 1, 0, 0, 0));
  return { month: target, start, end };
}

async function getLegMemberIds(rootUserId) {
  const directLegs = await prisma.user.findMany({
    where: { referredById: rootUserId },
    select: { id: true },
  });
  const legs = [];
  for (const leg of directLegs) {
    const ids = new Set([leg.id]);
    let frontier = [leg.id];
    for (let depth = 1; depth < 25 && frontier.length > 0; depth++) {
      const children = await prisma.user.findMany({
        where: { referredById: { in: frontier } },
        select: { id: true },
      });
      frontier = [];
      for (const c of children) {
        if (!ids.has(c.id)) {
          ids.add(c.id);
          frontier.push(c.id);
        }
      }
    }
    legs.push(Array.from(ids));
  }
  return legs;
}

export async function evaluateSalaryStatusForUser(userId, monthStr) {
  const { month, start, end } = getMonthRange(monthStr);
  const [legs, selfAgg, prevRanks] = await Promise.all([
    getLegMemberIds(userId),
    prisma.order.aggregate({
      where: {
        userId,
        status: { not: 'Cancelled' },
        paymentStatus: 'Paid',
        createdAt: { gte: start, lt: end },
      },
      _sum: { total: true },
    }),
    prisma.salaryRank.findMany({
      where: { userId },
      orderBy: { salaryAmount: 'desc' },
    }),
  ]);

  let lifetimeTeamBusiness = 0;
  let monthlyTeam = 0;
  const lifetimeLegTotals = [];
  const monthlyLegTotals = [];

  for (const legUserIds of legs) {
    const [lifeAgg, monAgg] = await Promise.all([
      prisma.order.aggregate({
        where: { userId: { in: legUserIds }, status: { not: 'Cancelled' }, paymentStatus: 'Paid' },
        _sum: { total: true },
      }),
      prisma.order.aggregate({
        where: {
          userId: { in: legUserIds },
          status: { not: 'Cancelled' },
          paymentStatus: 'Paid',
          createdAt: { gte: start, lt: end },
        },
        _sum: { total: true },
      }),
    ]);
    const lTot = Number(lifeAgg._sum.total || 0);
    const mTot = Number(monAgg._sum.total || 0);
    lifetimeLegTotals.push(lTot);
    monthlyLegTotals.push(mTot);
    lifetimeTeamBusiness += lTot;
    monthlyTeam += mTot;
  }

  const monthlySelf = Number(selfAgg._sum.total || 0);
  const maxLifetimeLeg = lifetimeLegTotals.length ? Math.max(...lifetimeLegTotals) : 0;
  const maxMonthlyLeg = monthlyLegTotals.length ? Math.max(...monthlyLegTotals) : 0;

  const lifetimeRatioPercent = lifetimeTeamBusiness > 0 ? Number(((maxLifetimeLeg / lifetimeTeamBusiness) * 100).toFixed(1)) : 0;
  const monthlyRatioPercent = monthlyTeam > 0 ? Number(((maxMonthlyLeg / monthlyTeam) * 100).toFixed(1)) : 0;

  const lifetimeRatioOk = lifetimeTeamBusiness > 0 && lifetimeLegTotals.length >= 2 && maxLifetimeLeg <= lifetimeTeamBusiness * 0.6;
  const monthlyRatioOk = monthlyTeam > 0 && monthlyLegTotals.length >= 2 && maxMonthlyLeg <= monthlyTeam * 0.6;

  let qualifiedTier = null;
  for (const tier of SALARY_RANKS) {
    if (lifetimeTeamBusiness >= tier.rankBusiness && lifetimeRatioOk) {
      qualifiedTier = tier;
    }
  }

  const highestStoredRank = prevRanks[0];
  let lifetimeTier = qualifiedTier;
  if (highestStoredRank) {
    const storedMatch = SALARY_RANKS.find((t) => t.designation === highestStoredRank.designation);
    if (storedMatch && (!lifetimeTier || storedMatch.rankBusiness > lifetimeTier.rankBusiness)) {
      lifetimeTier = storedMatch;
    }
  }

  const nextRank = lifetimeTier
    ? SALARY_RANKS.find((t) => t.rankBusiness > lifetimeTier.rankBusiness) || null
    : SALARY_RANKS[0];

  const hasPriorSalary = prevRanks.length > 0;
  const alreadyPaidThisMonth = prevRanks.some((r) => r.month === month);
  let salaryQualified = false;
  if (lifetimeTier) {
    if (!hasPriorSalary && qualifiedTier && lifetimeTier.designation === qualifiedTier.designation) {
      salaryQualified = true;
    } else {
      salaryQualified = monthlySelf >= lifetimeTier.monthlySelf && monthlyTeam >= lifetimeTier.monthlyTeam && monthlyRatioOk;
    }
  }

  return {
    month,
    lifetimeRank: lifetimeTier?.designation || null,
    rankBusinessTarget: lifetimeTier?.rankBusinessLabel || null,
    salaryAmount: lifetimeTier?.salary || 0,
    requiredMonthlySelf: lifetimeTier?.monthlySelf || nextRank?.monthlySelf || 0,
    requiredMonthlyTeam: lifetimeTier?.monthlyTeam || nextRank?.monthlyTeam || 0,
    nextRank: nextRank ? { designation: nextRank.designation, rankBusinessLabel: nextRank.rankBusinessLabel, rankBusiness: nextRank.rankBusiness, salary: nextRank.salary } : null,
    lifetimeTeamBusiness,
    lifetimeRatioPercent,
    lifetimeRatioQualified: lifetimeRatioOk,
    monthlySelf,
    monthlyTeam,
    monthlyRatioPercent,
    monthlyRatioQualified: monthlyRatioOk,
    salaryQualified,
    alreadyCreditedThisMonth: alreadyPaidThisMonth,
  };
}

export async function runMonthlySalaryClosing(monthStr) {
  const users = await prisma.user.findMany({
    where: { isBlocked: false },
    select: { id: true, name: true },
  });

  let creditedCount = 0;
  let totalCredited = 0;

  for (const u of users) {
    const st = await evaluateSalaryStatusForUser(u.id, monthStr);
    if (!st.lifetimeRank || !st.salaryQualified || st.alreadyCreditedThisMonth || st.salaryAmount <= 0) {
      continue;
    }
    await prisma.$transaction([
      prisma.salaryRank.create({
        data: {
          userId: u.id,
          designation: st.lifetimeRank,
          rankBusiness: st.rankBusinessTarget || '—',
          monthlySelf: st.monthlySelf,
          monthlyTeam: st.monthlyTeam,
          salaryAmount: st.salaryAmount,
          ratioQualified: true,
          month: st.month,
          status: 'Credited',
        },
      }),
      prisma.financialLedger.create({
        data: {
          userId: u.id,
          entryTitle: `Salary Income (${st.lifetimeRank} - ${st.month})`,
          type: 'Credit',
          category: 'SalaryIncome',
          amount: st.salaryAmount,
          status: 'Approved',
        },
      }),
    ]);
    creditedCount += 1;
    totalCredited += st.salaryAmount;
  }

  return { month: getMonthRange(monthStr).month, creditedCount, totalCredited };
}

export function buildFundStatusFromSalary(salaryStatus) {
  const biz = Number(salaryStatus?.lifetimeTeamBusiness || 0);
  const ratioOk = Boolean(salaryStatus?.lifetimeRatioQualified);

  const travellingQualified = ratioOk && biz >= 7500000;
  const carQualified = ratioOk && biz >= 10000000;
  const houseQualified = ratioOk && biz >= 12500000;

  const activeCtoPercent = houseQualified ? 0.75 : carQualified ? 0.5 : travellingQualified ? 0.25 : 0;

  return {
    lifetimeTeamBusiness: biz,
    ratioQualified: ratioOk,
    ratioPercent: salaryStatus?.lifetimeRatioPercent || 0,
    travellingQualified,
    carQualified,
    houseQualified,
    activeCtoPercent,
    tiers: FUND_TIERS.map((t) => ({
      ...t,
      qualified: ratioOk && biz >= t.businessRequired,
      progressPercent: Math.min(100, Math.round((biz / t.businessRequired) * 100)),
    })),
  };
}

export async function runMonthlyFundClosing(monthStr) {
  const { month, start, end } = getMonthRange(monthStr);

  const existingClosing = await prisma.financialLedger.findFirst({
    where: {
      category: { in: ['TravellingFund', 'CarFund', 'HouseFund'] },
      entryTitle: { contains: `(${month})` },
    },
    select: { id: true },
  });
  if (existingClosing) {
    throw new AppError(`Fund CTO closing for ${month} has already been processed.`, 409);
  }

  const [ctoAgg, users] = await Promise.all([
    prisma.order.aggregate({
      where: {
        status: { not: 'Cancelled' },
        paymentStatus: 'Paid',
        createdAt: { gte: start, lt: end },
      },
      _sum: { total: true },
    }),
    prisma.user.findMany({ where: { isBlocked: false }, select: { id: true } }),
  ]);

  const monthlyCto = Number(ctoAgg._sum.total || 0);
  const poolAmountPerFund = Number(((monthlyCto * 0.25) / 100).toFixed(2));
  if (monthlyCto <= 0 || poolAmountPerFund <= 0) {
    return { month, monthlyCto: 0, poolAmountPerFund: 0, creditedUsers: 0, totalDistributed: 0 };
  }

  const statuses = [];
  for (const u of users) {
    const st = await evaluateSalaryStatusForUser(u.id, month);
    const fs = buildFundStatusFromSalary(st);
    if (fs.travellingQualified || fs.carQualified || fs.houseQualified) {
      statuses.push({ userId: u.id, ...fs });
    }
  }

  const travellingWinners = statuses.filter((s) => s.travellingQualified);
  const carWinners = statuses.filter((s) => s.carQualified);
  const houseWinners = statuses.filter((s) => s.houseQualified);

  const shareFor = (winners) => (winners.length ? Number((poolAmountPerFund / winners.length).toFixed(2)) : 0);
  const travellingShare = shareFor(travellingWinners);
  const carShare = shareFor(carWinners);
  const houseShare = shareFor(houseWinners);

  let totalDistributed = 0;

  for (const s of statuses) {
    const addTravel = s.travellingQualified ? travellingShare : 0;
    const addCar = s.carQualified ? carShare : 0;
    const addHouse = s.houseQualified ? houseShare : 0;
    if (addTravel + addCar + addHouse <= 0) continue;

    const ops = [
      prisma.fundProgress.upsert({
        where: { userId: s.userId },
        create: {
          userId: s.userId,
          totalBusiness: s.lifetimeTeamBusiness,
          travellingFund: addTravel,
          carFund: addCar,
          houseFund: addHouse,
        },
        update: {
          totalBusiness: s.lifetimeTeamBusiness,
          ...(addTravel > 0 ? { travellingFund: { increment: addTravel } } : {}),
          ...(addCar > 0 ? { carFund: { increment: addCar } } : {}),
          ...(addHouse > 0 ? { houseFund: { increment: addHouse } } : {}),
        },
      }),
    ];

    if (addTravel > 0) {
      ops.push(
        prisma.financialLedger.create({
          data: {
            userId: s.userId,
            entryTitle: `Travelling Fund CTO 0.25% (${month})`,
            type: 'Credit',
            category: 'TravellingFund',
            amount: addTravel,
            status: 'Approved',
          },
        })
      );
      totalDistributed += addTravel;
    }
    if (addCar > 0) {
      ops.push(
        prisma.financialLedger.create({
          data: {
            userId: s.userId,
            entryTitle: `Car Fund CTO 0.25% (${month})`,
            type: 'Credit',
            category: 'CarFund',
            amount: addCar,
            status: 'Approved',
          },
        })
      );
      totalDistributed += addCar;
    }
    if (addHouse > 0) {
      ops.push(
        prisma.financialLedger.create({
          data: {
            userId: s.userId,
            entryTitle: `House Fund CTO 0.25% (${month})`,
            type: 'Credit',
            category: 'HouseFund',
            amount: addHouse,
            status: 'Approved',
          },
        })
      );
      totalDistributed += addHouse;
    }

    await prisma.$transaction(ops);
  }

  return {
    month,
    monthlyCto,
    poolAmountPerFund,
    creditedUsers: statuses.length,
    totalDistributed: Number(totalDistributed.toFixed(2)),
  };
}

export async function evaluateRewardsStatusForUser(userId, salaryStatus) {
  const claims = await prisma.rewardClaim.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });

  const latestTake = claims.find((c) => ['take', 'claim'].includes(String(c.action).toLowerCase()));
  const resetAt = latestTake ? latestTake.createdAt : null;

  let currentRewardBusiness = Number(salaryStatus?.lifetimeTeamBusiness || 0);
  let ratioQualified = Boolean(salaryStatus?.lifetimeRatioQualified);

  if (resetAt) {
    const legs = await getLegMemberIds(userId);
    let totalAfterReset = 0;
    const legTotals = [];
    for (const legUserIds of legs) {
      const agg = await prisma.order.aggregate({
        where: {
          userId: { in: legUserIds },
          status: { not: 'Cancelled' },
          paymentStatus: 'Paid',
          createdAt: { gt: resetAt },
        },
        _sum: { total: true },
      });
      const tot = Number(agg._sum.total || 0);
      legTotals.push(tot);
      totalAfterReset += tot;
    }
    const maxLeg = legTotals.length ? Math.max(...legTotals) : 0;
    currentRewardBusiness = totalAfterReset;
    ratioQualified = totalAfterReset > 0 && legTotals.length >= 2 && maxLeg <= totalAfterReset * 0.6;
  }

  const skippedSinceReset = new Set(
    claims
      .filter((c) => String(c.action).toLowerCase() === 'skip' && (!resetAt || c.createdAt > resetAt))
      .map((c) => c.tierLabel)
  );

  let nextEligibleReward = null;
  for (const tier of LIFE_TIME_REWARDS) {
    if (skippedSinceReset.has(tier.tierLabel)) continue;
    nextEligibleReward = {
      ...tier,
      eligible: ratioQualified && currentRewardBusiness >= tier.businessRequired,
      progressPercent: Math.min(100, Math.round((currentRewardBusiness / tier.businessRequired) * 100)),
    };
    break;
  }

  return {
    currentRewardBusiness,
    ratioQualified,
    resetAt,
    nextMilestone: nextEligibleReward,
  };
}
