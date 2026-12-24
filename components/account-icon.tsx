import { Banknote, CreditCard, HandCoins, Landmark, TrendingUp, Wallet } from "lucide-react";
import { IconTile, type Tone } from "@/components/ui";
import type { Account } from "@/lib/data/accounts";

const LOOKS: Record<Account["kind"], { icon: typeof Landmark; tone: Tone }> = {
  bank: { icon: Landmark, tone: "aqua" },
  cash: { icon: Banknote, tone: "aqua" },
  wallet: { icon: Wallet, tone: "aqua" },
  card: { icon: CreditCard, tone: "coral" },
  investment: { icon: TrendingUp, tone: "violet" },
  loan: { icon: HandCoins, tone: "amber" },
};

export function AccountIcon({ kind }: { kind: Account["kind"] }) {
  const { icon: Icon, tone } = LOOKS[kind];
  return (
    <IconTile tone={tone}>
      <Icon />
    </IconTile>
  );
}
