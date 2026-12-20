type Arrival = {
  archived?: boolean;
  isNewArrival?: boolean;
  statusTags?: readonly string[] | null;
  arrivedAt?: string | null;
  createdAt?: string | null;
};

const recentWindow = 48 * 60 * 60 * 1000;

function arrivalTime(item: Arrival) {
  return Date.parse(item.arrivedAt || item.createdAt || '');
}

export function selectFreshArrivals<T extends Arrival>(products: readonly T[], now: number): T[] {
  return products
    .filter(product => {
      if (product.archived || product.statusTags?.includes('upcoming')) return false;
      const time = arrivalTime(product);
      if (time > now) return false;
      return Boolean(product.isNewArrival || product.statusTags?.includes('newArrival')
        || (Number.isFinite(time) && now - time < recentWindow));
    })
    .sort((a, b) => (arrivalTime(b) || 0) - (arrivalTime(a) || 0));
}
