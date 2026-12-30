import { bonusEarnQepik, pointsToBonus, proportionalReward } from '../commerce/bonus';

describe('customer reward accounting', () => {
  test('ten manat earns fifty qepik', () => expect(bonusEarnQepik(10)).toBe(50));
  test('converts only complete point lots', () => {
    expect(pointsToBonus(100)).toBe(10);
    expect(pointsToBonus(250)).toBe(0);
    expect(pointsToBonus(-100)).toBe(0);
  });
  test('partial return cumulative reversal never exceeds the reward', () => {
    expect(proportionalReward(51, 300, 1000)).toBe(15);
    expect(proportionalReward(51, 1200, 1000)).toBe(51);
    expect(proportionalReward(51, 0, 1000)).toBe(0);
  });
});
