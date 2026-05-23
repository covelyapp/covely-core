export interface MerchantStats {
  merchantName: string;
  currentSpend: number;
  previousSpend: number;
  trendPct: number;
  history: { date: string; amount: number }[];
}
export async function getTopMerchants(fromDate: string, toDate: string, accountId?: string, limit: number = 20): Promise<MerchantStats[]> {
  return [];
}
