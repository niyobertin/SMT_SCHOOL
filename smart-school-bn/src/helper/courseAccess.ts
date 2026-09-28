export function isFreeCourse(course: { type?: string | null; price?: number | null }) {
  return String(course.type || "free").trim().toLowerCase() !== "paid";
}

export function normalizeCourseType(value: unknown): "free" | "paid" {
  return String(value || "free").trim().toLowerCase() === "paid" ? "paid" : "free";
}

export function parseBool(value: unknown): boolean {
  return value === true || value === "true" || value === "1" || value === "on";
}

export function parsePrice(value: unknown): number {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return amount;
}

export function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {
      // comma-separated form field
    }
    return value.split(",").map((item) => item.trim()).filter(Boolean);
  }
  return [];
}
