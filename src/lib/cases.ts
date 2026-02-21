import { getSupabaseClient } from "./supabase";

export type CaseRecord = {
  id: string;
  disease: string;
  disease_spec: string | null;
  hospital_name: string;
  age: number | null;
  gender: string | null;
  severity: string | null;
  treatment: string | null;
  treatment_start_date: string | null;
  treatment_end_date: string | null;
  total_cost_inr: number | null;
  outcome: string | null;
  side_effects: string | null;
  report_available: boolean | null;
  created_at: string;
};

export type CaseFilters = {
  disease?: string | null;
  hospital_name?: string | null;
  severity?: string | null;
  gender?: string | null;
};

export type FilterOptions = {
  diseases: string[];
  hospitals: string[];
  severities: string[];
  genders: string[];
};

export async function fetchCases(
  filters: CaseFilters = {}
): Promise<CaseRecord[]> {
  const supabase = getSupabaseClient();

  let query = supabase.from("cases").select("*");

  if (filters.disease) {
    query = query.eq("disease", filters.disease);
  }

  if (filters.hospital_name) {
    query = query.eq("hospital_name", filters.hospital_name);
  }

  if (filters.severity) {
    query = query.eq("severity", filters.severity);
  }

  if (filters.gender) {
    query = query.eq("gender", filters.gender);
  }

  const { data, error } = await query.order("created_at", {
    ascending: false,
  });

  if (error) {
    console.error("Error fetching cases from Supabase", error);
    throw new Error("Failed to load cases from Supabase.");
  }

  return (data ?? []) as CaseRecord[];
}

type DistinctRow = Record<string, string | null>;

async function fetchDistinctValues(column: string): Promise<string[]> {
  const supabase = getSupabaseClient();

  const { data, error } = await supabase
    .from("cases")
    .select(column)
    .not(column, "is", null);

  if (error) {
    console.error(`Error fetching distinct values for ${column}`, error);
    throw new Error(`Failed to load ${column} filter options.`);
  }

  const rows = (data ?? []) as unknown as DistinctRow[];

  const unique = new Set<string>();

  for (const row of rows) {
    const value = row[column];
    if (typeof value === "string" && value.length > 0) {
      unique.add(value);
    }
  }

  return Array.from(unique).sort((a, b) => a.localeCompare(b));
}

export async function fetchFilterOptions(): Promise<FilterOptions> {
  const [diseases, hospitals, severities, genders] = await Promise.all([
    fetchDistinctValues("disease"),
    fetchDistinctValues("hospital_name"),
    fetchDistinctValues("severity"),
    fetchDistinctValues("gender"),
  ]);

  return {
    diseases,
    hospitals,
    severities,
    genders,
  };
}

