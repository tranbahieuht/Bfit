export const membershipPlans = [
  {
    id: 'monthly',
    label: 'Gói tháng',
    price: 545_000,
    period: 'tháng',
    monthlyEquivalent: null,
  },
  {
    id: '90-days',
    label: 'Gói 90 ngày',
    price: 1_500_000,
    period: '90 ngày',
    monthlyEquivalent: 500_000,
  },
] as const;

const numberFormat = new Intl.NumberFormat('vi-VN');

export function formatMembershipPrice(price: number) {
  return `${numberFormat.format(price)}\u00a0₫`;
}

export function getMembershipPlan(id: unknown) {
  return membershipPlans.find((plan) => plan.id === id);
}
