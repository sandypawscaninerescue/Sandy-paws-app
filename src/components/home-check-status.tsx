export function AddressMatchBadge({ matches, hasMail }: { matches: boolean; hasMail: boolean }) {
  if (matches) {
    return (
      <span className="inline-flex items-center rounded-full bg-[#e5f2ef] px-2.5 py-1 text-xs font-semibold text-[#1b555a]">
        ID address matches
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-[#f8ebd4] px-2.5 py-1 text-xs font-semibold text-[#7a4e0d]">
      {hasMail ? "ID address does NOT match — mail provided" : "ID address does NOT match"}
    </span>
  );
}

export function ApprovalEmailStatus({ status }: { status: string }) {
  if (status === "sent") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#e7f0df] px-2.5 py-1 text-xs font-semibold text-[#34562e]">
        Approval email sent
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#f8e4e0] px-2.5 py-1 text-xs font-semibold text-[#8d3328]">
        Approval email failed
      </span>
    );
  }
  return null;
}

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
