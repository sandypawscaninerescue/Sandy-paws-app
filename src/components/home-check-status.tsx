export function HomeCheckStatus({ status }: { status: string }) {
  const label = status === "approved" ? "Approved" : status === "rejected" ? "Rejected" : "Pending";
  const tone =
    status === "approved"
      ? "bg-[#e7f0df] text-[#34562e]"
      : status === "rejected"
        ? "bg-[#f8e4e0] text-[#8d3328]"
        : "bg-[#f8ebd4] text-[#7a4e0d]";
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{label}</span>;
}
