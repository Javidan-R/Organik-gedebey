// Summary card

type SummaryCardProps = {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  highlight?: boolean;
};

function SummaryCard({ label, value, icon, highlight }: SummaryCardProps) {
  return (
    <div
      className={`flex min-w-0 items-center gap-2 rounded-ui-sm border px-2 py-2 shadow-ui sm:gap-3 sm:px-3 ${
        highlight
          ? 'border-red-200 bg-red-50 text-red-800'
          : 'border-ui-line bg-ui-surface text-ui-ink'
      }`}
    >
      <div
        className={`hidden h-8 w-8 shrink-0 items-center sm:flex justify-center rounded-xl ${
          highlight ? 'bg-red-100 text-red-600' : 'bg-ui-tint text-ui-brand'
        }`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[10px] leading-tight text-ui-muted sm:text-[11px]">{label}</p>
        <p className="text-sm font-semibold tabular-nums">{value}</p>
      </div>
    </div>
  );
}

export default SummaryCard;