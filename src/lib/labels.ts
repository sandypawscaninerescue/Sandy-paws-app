export const DOG_STATUSES = ["AVAILABLE", "FOSTERED", "ADOPTED"] as const;
export type DogStatus = (typeof DOG_STATUSES)[number];

export const SEXES = ["FEMALE", "MALE", "UNKNOWN"] as const;
export const ALTERED = ["YES", "NO", "UNKNOWN"] as const;
export const RECORD_CATEGORIES = ["VET", "VACCINE", "OTHER"] as const;
export const APPLICATION_STATUSES = ["NEW", "REVIEWING", "APPROVED", "DECLINED"] as const;

export function dogStatusLabel(status: string) {
  switch (status) {
    case "AVAILABLE":
      return "Available";
    case "FOSTERED":
      return "In foster";
    case "ADOPTED":
      return "Adopted";
    default:
      return status;
  }
}

export function sexLabel(sex: string) {
  switch (sex) {
    case "FEMALE":
      return "Female";
    case "MALE":
      return "Male";
    default:
      return "Unknown";
  }
}

export function alteredLabel(altered: string) {
  switch (altered) {
    case "YES":
      return "Spayed / neutered";
    case "NO":
      return "Not yet";
    default:
      return "Not recorded";
  }
}

export function recordCategoryLabel(category: string) {
  switch (category) {
    case "VET":
      return "Vet visit";
    case "VACCINE":
      return "Vaccines";
    default:
      return "Other";
  }
}

export function applicationStatusLabel(status: string) {
  switch (status) {
    case "NEW":
      return "New";
    case "REVIEWING":
      return "Reviewing";
    case "APPROVED":
      return "Approved";
    case "DECLINED":
      return "Declined";
    default:
      return status;
  }
}

export function statusTone(status: string) {
  switch (status) {
    case "AVAILABLE":
      return "bg-[#e5f2ef] text-[#1b555a]";
    case "FOSTERED":
      return "bg-[#f8ebd4] text-[#7a4e0d]";
    case "ADOPTED":
      return "bg-[#e7f0df] text-[#34562e]";
    case "APPROVED":
      return "bg-[#e7f0df] text-[#34562e]";
    case "DECLINED":
      return "bg-[#f8e4e0] text-[#8d3328]";
    case "REVIEWING":
      return "bg-[#f8ebd4] text-[#7a4e0d]";
    default:
      return "bg-muted text-foreground";
  }
}
