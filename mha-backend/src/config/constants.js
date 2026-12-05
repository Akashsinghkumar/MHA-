export const UNIT_VALUE_INR = 5000;
export const PROFIT_SHARE_PERCENT = 20;
export const PAYOUT_DEDUCTION_PERCENT = 10;

// 25-level referral commission rates (total 21%)
export const LEVEL_COMMISSION_RATES = [
  { minLevel: 1, maxLevel: 1, rate: 8 },
  { minLevel: 2, maxLevel: 4, rate: 2 },
  { minLevel: 5, maxLevel: 5, rate: 1 },
  { minLevel: 6, maxLevel: 9, rate: 0.5 },
  { minLevel: 10, maxLevel: 25, rate: 0.25 },
];

export const SPONSOR_GENERATION_RATES = {
  1: 0.5,
  2: 0.25,
  3: 0.25,
};

export const ADMIN_ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  MANAGER: 'MANAGER',
  SUPPORT_STAFF: 'SUPPORT_STAFF',
  FINANCE: 'FINANCE',
};

// 17-tier Salary Income Rank Table (Lifetime rank + Monthly Self/Team + 60:40 ratio)
export const SALARY_RANKS = [
  { rankBusinessLabel: '3 L', rankBusiness: 300000, designation: 'Sales Advisor', salary: 2500, monthlySelf: 10000, monthlyTeam: 25000 },
  { rankBusinessLabel: '6 L', rankBusiness: 600000, designation: 'SR. Sales Advisor', salary: 5000, monthlySelf: 20000, monthlyTeam: 60000 },
  { rankBusinessLabel: '10 L', rankBusiness: 1000000, designation: 'Sales Organiser', salary: 7500, monthlySelf: 40000, monthlyTeam: 80000 },
  { rankBusinessLabel: '15 L', rankBusiness: 1500000, designation: 'SR. Sales Organiser', salary: 10000, monthlySelf: 60000, monthlyTeam: 150000 },
  { rankBusinessLabel: '25 L', rankBusiness: 2500000, designation: 'Sales Development Officer', salary: 20000, monthlySelf: 100000, monthlyTeam: 350000 },
  { rankBusinessLabel: '35 L', rankBusiness: 3500000, designation: 'SR. Sales Development Officer', salary: 30000, monthlySelf: 200000, monthlyTeam: 600000 },
  { rankBusinessLabel: '50 L', rankBusiness: 5000000, designation: 'Sales Assistant Manager', salary: 45000, monthlySelf: 300000, monthlyTeam: 1000000 },
  { rankBusinessLabel: '75 L', rankBusiness: 7500000, designation: 'Sales Manager', salary: 60000, monthlySelf: 600000, monthlyTeam: 1600000 },
  { rankBusinessLabel: '1 Cr', rankBusiness: 10000000, designation: 'SR. Sales Manager', salary: 80000, monthlySelf: 900000, monthlyTeam: 2500000 },
  { rankBusinessLabel: '1.25 Cr', rankBusiness: 12500000, designation: 'Area Sales Manager', salary: 100000, monthlySelf: 1200000, monthlyTeam: 4000000 },
  { rankBusinessLabel: '2.5 Cr', rankBusiness: 25000000, designation: 'SR. Area Sales Manager', salary: 200000, monthlySelf: 2000000, monthlyTeam: 7500000 },
  { rankBusinessLabel: '4 Cr', rankBusiness: 40000000, designation: 'DIST. Sales Manager', salary: 300000, monthlySelf: 2500000, monthlyTeam: 12500000 },
  { rankBusinessLabel: '5 Cr', rankBusiness: 50000000, designation: 'Zonal Manager', salary: 400000, monthlySelf: 3500000, monthlyTeam: 20000000 },
  { rankBusinessLabel: '6 Cr', rankBusiness: 60000000, designation: 'Zonal Head', salary: 500000, monthlySelf: 4500000, monthlyTeam: 30000000 },
  { rankBusinessLabel: '7.5 Cr', rankBusiness: 75000000, designation: 'Regional Manager', salary: 600000, monthlySelf: 5000000, monthlyTeam: 40000000 },
  { rankBusinessLabel: '10 Cr', rankBusiness: 100000000, designation: 'Regional Head', salary: 800000, monthlySelf: 6000000, monthlyTeam: 50000000 },
  { rankBusinessLabel: '15 Cr', rankBusiness: 150000000, designation: 'Development Director', salary: 1000000, monthlySelf: 7500000, monthlyTeam: 60000000 },
];

// Travelling, Car & House Funds (0.25% CTO per fund, cumulative qualification, 60:40 ratio)
export const FUND_TIERS = [
  {
    key: 'travelling',
    name: 'Travelling Fund',
    businessLabel: '75 Lakh',
    businessRequired: 7500000,
    ctoPercent: 0.25,
    cumulativeCtoPercent: 0.25,
    receivesFrom: 'Travelling Fund',
  },
  {
    key: 'car',
    name: 'Car Fund',
    businessLabel: '1 Cr',
    businessRequired: 10000000,
    ctoPercent: 0.25,
    cumulativeCtoPercent: 0.5,
    receivesFrom: 'Car Fund + Travelling Fund',
  },
  {
    key: 'house',
    name: 'House Fund',
    businessLabel: '1.25 Cr',
    businessRequired: 12500000,
    ctoPercent: 0.25,
    cumulativeCtoPercent: 0.75,
    receivesFrom: 'House + Car + Travelling Fund',
  },
];

// 17-tier Life Time Rewards (60:40 basis; Take resets count to 0, Skip continues)
export const LIFE_TIME_REWARDS = [
  { tierLabel: '3 L', businessRequired: 300000, rewardName: 'Mixer' },
  { tierLabel: '6 L', businessRequired: 600000, rewardName: 'Gas Stove' },
  { tierLabel: '10 L', businessRequired: 1000000, rewardName: 'Trolley' },
  { tierLabel: '15 L', businessRequired: 1500000, rewardName: 'Tab' },
  { tierLabel: '25 L', businessRequired: 2500000, rewardName: 'LED 32"' },
  { tierLabel: '35 L', businessRequired: 3500000, rewardName: 'Sofa Set' },
  { tierLabel: '50 L', businessRequired: 5000000, rewardName: 'Big Sofa Set' },
  { tierLabel: '75 L', businessRequired: 7500000, rewardName: 'Bike DP 60k' },
  { tierLabel: '1 Cr', businessRequired: 10000000, rewardName: 'Bullet DP 80k' },
  { tierLabel: '1.25 Cr', businessRequired: 12500000, rewardName: 'Car DP 1 Lakh' },
  { tierLabel: '2.5 Cr', businessRequired: 25000000, rewardName: 'Car DP 2 Lakh' },
  { tierLabel: '4 Cr', businessRequired: 40000000, rewardName: 'Car DP 3 Lakh' },
  { tierLabel: '5 Cr', businessRequired: 50000000, rewardName: 'Car DP 4 Lakh' },
  { tierLabel: '6 Cr', businessRequired: 60000000, rewardName: '5 Lakh Cash' },
  { tierLabel: '7.5 Cr', businessRequired: 75000000, rewardName: '7.5 Lakh Cash' },
  { tierLabel: '10 Cr', businessRequired: 100000000, rewardName: '10 Lakh Cash' },
  { tierLabel: '15 Cr', businessRequired: 150000000, rewardName: '15 Lakh Cash' },
];
