export const rules = {
  version: 'demo-3.0',
  period: 'Year-end 2026',
  currency: 'HKD',
  maximumCents: 100000000000,
  agent: {
    persistencyMinimum: 88,
    netCasesMinimum: 10,
    lifeRouteCents: 8000000,
    healthRouteCases: 8,
    balancedRouteCents: 4000000,
    balancedRouteCases: 4
  },
  senior: {
    persistencyMinimum: 80
  },
  tiers: [
    { thresholdCents: 0, rate: 0 },
    { thresholdCents: 10000000, rate: 8 },
    { thresholdCents: 15000000, rate: 10 },
    { thresholdCents: 20000000, rate: 12 },
    { thresholdCents: 25000000, rate: 15 },
    { thresholdCents: 30000000, rate: 18 },
    { thresholdCents: 35000000, rate: 21 },
    { thresholdCents: 40000000, rate: 24 },
    { thresholdCents: 50000000, rate: 28 }
  ]
};

export const samples = [
  { id: 'EX-001', name: 'Avery', role: 'Agent', netCases: '14', hpCases: '2', lifeAfyp: '210000.00', generalNsc: '40000.00', persistency: '93.5' },
  { id: 'EX-002', name: 'Jordan', role: 'Agent', netCases: '12', hpCases: '11', lifeAfyp: '30000.00', generalNsc: '150000.00', persistency: '90.0' },
  { id: 'EX-003', name: 'Casey', role: 'Agent', netCases: '11', hpCases: '5', lifeAfyp: '45000.00', generalNsc: '90000.00', persistency: '89.0' },
  { id: 'EX-004', name: 'Morgan', role: 'Agent', netCases: '8', hpCases: '9', lifeAfyp: '200000.00', generalNsc: '100000.00', persistency: '95.0' },
  { id: 'EX-005', name: 'Riley', role: 'Agent', netCases: '15', hpCases: '4', lifeAfyp: '60000.00', generalNsc: '250000.00', persistency: '87.5' },
  { id: 'EX-006', name: 'Taylor', role: 'Senior Manager and above', netCases: '4', hpCases: '1', lifeAfyp: '150000.00', generalNsc: '240000.00', persistency: '81.0' },
  { id: 'EX-007', name: 'Sam', role: 'Senior Manager and above', netCases: '20', hpCases: '6', lifeAfyp: '180000.00', generalNsc: '150000.00', persistency: '79.5' },
  { id: 'EX-008', name: 'Quinn', role: 'Agent', netCases: '18', hpCases: '6', lifeAfyp: '520000.00', generalNsc: '180000.00', persistency: '96.0' }
];
