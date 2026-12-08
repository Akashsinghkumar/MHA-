import prisma from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  buildFundStatusFromSalary,
  calculatePayoutBreakdown,
  evaluateRewardsStatusForUser,
  evaluateSalaryStatusForUser,
} from '../services/mlmService.js';
import { LIFE_TIME_REWARDS } from '../config/constants.js';
import { getUploadedFileUrl } from '../services/uploadService.js';
import {
  validateAadhaar12,
  validateBankOrUpi,
  validatePanNumber,
  verifyIfscLive,
  verifyKycDocumentImage,
} from '../services/kycValidationService.js';

export async function getMyUnits(req, res, next) {
  try {
    const [units, orderTotals] = await Promise.all([
      prisma.memberUnit.findMany({
        where: { userId: req.user.id },
        orderBy: { unitNumber: 'asc' },
      }),
      prisma.order.aggregate({
        where: { userId: req.user.id, status: { not: 'Cancelled' } },
        _sum: { total: true },
      }),
    ]);

    res.json({
      totalPurchase: Number(orderTotals._sum.total || 0),
      completedUnits: units.length,
      carryForward: Number(req.user.carryForward || 0),
      units,
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyReferralTree(req, res, next) {
  try {
    const directReferrals = await prisma.user.findMany({
      where: { referredById: req.user.id },
      select: { id: true, name: true, phone: true, referralCode: true, createdAt: true },
    });

    const levelSummary = await prisma.commission.groupBy({
      by: ['level'],
      where: { userId: req.user.id },
      _sum: { amount: true },
      _count: { id: true },
      orderBy: { level: 'asc' },
    });

    res.json({
      referralCode: req.user.referralCode,
      directReferrals,
      levelSummary,
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyCommissions(req, res, next) {
  try {
    const commissions = await prisma.commission.findMany({
      where: { userId: req.user.id },
      include: { sourceUser: { select: { name: true, referralCode: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ commissions });
  } catch (err) {
    next(err);
  }
}

export async function getMyProfitShare(req, res, next) {
  try {
    const history = await prisma.profitSharing.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ history });
  } catch (err) {
    next(err);
  }
}

export async function getMySponsorBenefits(req, res, next) {
  try {
    const benefits = await prisma.sponsorBenefit.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ benefits });
  } catch (err) {
    next(err);
  }
}

export async function getMySalaryAndFunds(req, res, next) {
  try {
    await prisma.rewardClaim.deleteMany({
      where: {
        userId: req.user.id,
        rewardName: { in: ['Starter Milestone Gift', 'Silver Achiever Bonus'] },
      },
    });
    const [salaryStatus, salaryRanks, fundProgress, rewardClaims] = await Promise.all([
      evaluateSalaryStatusForUser(req.user.id),
      prisma.salaryRank.findMany({
        where: { userId: req.user.id },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.fundProgress.findUnique({ where: { userId: req.user.id } }),
      prisma.rewardClaim.findMany({
        where: { userId: req.user.id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const fundStatus = buildFundStatusFromSalary(salaryStatus);
    const rewardStatus = await evaluateRewardsStatusForUser(req.user.id, salaryStatus);
    res.json({ salaryStatus, fundStatus, rewardStatus, salaryRanks, fundProgress, rewardClaims });
  } catch (err) {
    next(err);
  }
}

export async function claimReward(req, res, next) {
  try {
    const actionInput = String(req.body?.action || '').trim().toLowerCase();
    const action =
      actionInput === 'skip'
        ? 'Skip'
        : actionInput === 'claim'
          ? 'Claim'
          : actionInput === 'take'
            ? 'Take'
            : '';
    if (!action) {
      throw new AppError('Action must be Claim or Skip', 400);
    }

    const salaryStatus = await evaluateSalaryStatusForUser(req.user.id);
    const rewardStatus = await evaluateRewardsStatusForUser(req.user.id, salaryStatus);
    const nextTier = rewardStatus.nextMilestone;

    if (!nextTier || !nextTier.eligible) {
      throw new AppError(
        'You have not yet met the required 60:40 team business for this Life Time Reward milestone.',
        400
      );
    }

    const tierLabel = req.body?.tierLabel || nextTier.tierLabel;
    const rewardName = req.body?.rewardName || nextTier.rewardName;
    const validTier = LIFE_TIME_REWARDS.find((t) => t.tierLabel === tierLabel);
    if (!validTier) {
      throw new AppError('Invalid reward milestone tier', 400);
    }

    const claim = await prisma.rewardClaim.create({
      data: {
        userId: req.user.id,
        tierLabel: validTier.tierLabel,
        rewardName: validTier.rewardName,
        action,
        status: action === 'Skip' ? 'Skipped' : 'Pending',
      },
    });
    res.status(201).json({ claim });
  } catch (err) {
    next(err);
  }
}

export async function getMyLedger(req, res, next) {
  try {
    const entries = await prisma.financialLedger.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
    });

    const credits = entries
      .filter((e) => e.type === 'Credit' && e.status !== 'Reversed')
      .reduce((s, e) => s + Number(e.amount), 0);
    const debits = entries
      .filter((e) => e.type === 'Debit' && e.status !== 'Reversed')
      .reduce((s, e) => s + Number(e.amount), 0);

    res.json({
      entries,
      walletBalance: Number((credits - debits).toFixed(2)),
    });
  } catch (err) {
    next(err);
  }
}

export async function requestPayout(req, res, next) {
  try {
    if (req.user.kycStatus !== 'Verified') {
      throw new AppError('Complete and verify KYC before requesting a payout', 400);
    }

    const { amount, bankOrUpi } = req.body;
    const breakdown = calculatePayoutBreakdown(amount);
    if (breakdown.requestedAmount <= 0) {
      throw new AppError('Payout amount must be greater than zero', 400);
    }

    const payout = await prisma.$transaction(async (tx) => {
      const created = await tx.payout.create({
        data: {
          userId: req.user.id,
          requestedAmount: breakdown.requestedAmount,
          deductionAmount: breakdown.deductionAmount,
          netAmount: breakdown.netAmount,
          bankOrUpi,
          status: 'Pending',
        },
      });

      await tx.financialLedger.create({
        data: {
          userId: req.user.id,
          entryTitle: `Payout request #${created.id}`,
          type: 'Debit',
          category: 'Payout',
          amount: breakdown.requestedAmount,
          status: 'Processing',
          referenceId: String(created.id),
        },
      });
      return created;
    });

    res.status(201).json({ payout });
  } catch (err) {
    next(err);
  }
}

export async function getMyPayouts(req, res, next) {
  try {
    const payouts = await prisma.payout.findMany({
      where: { userId: req.user.id },
      orderBy: { requestedAt: 'desc' },
    });
    res.json({ payouts });
  } catch (err) {
    next(err);
  }
}

export async function checkIfscCode(req, res, next) {
  try {
    const info = await verifyIfscLive(req.params.ifsc);
    res.json(info);
  } catch (err) {
    next(err);
  }
}

export async function submitKyc(req, res, next) {
  try {
    const { fullName, panNumber, bankOrUpi, ifscCode, aadhaarNumber, aadhaarLast4 } = req.body;
    const cleanPan = validatePanNumber(panNumber);

    const duplicatePan = await prisma.kycDocument.findFirst({
      where: {
        panNumber: cleanPan,
        userId: { not: req.user.id },
        status: { not: 'Rejected' },
      },
      select: { id: true },
    });
    if (duplicatePan) {
      throw new AppError('This PAN number is already linked to another member KYC.', 409);
    }

    const { aadhaar12, aadhaarLast4: verifiedLast4 } = validateAadhaar12(aadhaarNumber || aadhaarLast4);
    const { bankOrUpi: cleanBankOrUpi, ifscCode: verifiedIfsc, ifscInfo } = await validateBankOrUpi(
      bankOrUpi,
      ifscCode
    );

    const docFile = req.files?.document?.[0] || req.file || null;
    const bankFile = req.files?.bankProof?.[0] || null;
    await verifyKycDocumentImage({ file: docFile, panNumber: cleanPan, aadhaar12 });

    const [docUrl, bankProofUrl] = await Promise.all([
      docFile ? getUploadedFileUrl(docFile) : null,
      bankFile ? getUploadedFileUrl(bankFile) : null,
    ]);

    const kyc = await prisma.$transaction(async (tx) => {
      const created = await tx.kycDocument.create({
        data: {
          userId: req.user.id,
          fullName: String(fullName || req.user.name || 'Member').trim(),
          panNumber: cleanPan,
          aadhaarLast4: verifiedLast4,
          bankOrUpi: cleanBankOrUpi,
          ifscCode: verifiedIfsc,
          docUrl,
          bankProofUrl,
          status: 'Pending',
        },
      });
      await tx.user.update({
        where: { id: req.user.id },
        data: { kycStatus: 'Submitted' },
      });
      return created;
    });

    res.status(201).json({ kyc, bankInfo: ifscInfo });
  } catch (err) {
    next(err);
  }
}
