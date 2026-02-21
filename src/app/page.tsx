'use client';

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  Pie,
} from "react-chartjs-2";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";
import {
  type CaseFilters,
  type CaseRecord,
  type FilterOptions,
  fetchCases,
  fetchFilterOptions,
} from "@/lib/cases";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Tooltip,
  Legend
);

const ROWS_PER_PAGE = 10;

type SummaryStats = {
  totalCases: number;
  recoveryRate: number;
  averageCost: number;
  averageDuration: number;
};

function calculateDurationDays(
  start: string | null,
  end: string | null
): number | null {
  if (!start || !end) return null;

  const startDate = new Date(start);
  const endDate = new Date(end);

  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    endDate.getTime() < startDate.getTime()
  ) {
    return null;
  }

  const diffMs = endDate.getTime() - startDate.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

function formatCurrencyInr(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatPercentage(value: number): string {
  return `${value.toFixed(1)}%`;
}

type ReportsModalProps = {
  open: boolean;
  onClose: () => void;
  caseRecord: CaseRecord | null;
};

function ReportsModal({ open, onClose, caseRecord }: ReportsModalProps) {
  if (!open || !caseRecord) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Reports for {caseRecord.disease}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {caseRecord.hospital_name} · Age {caseRecord.age ?? "N/A"} ·{" "}
              {caseRecord.gender ?? "Unknown"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700"
          >
            <span className="sr-only">Close</span>
            ×
          </button>
        </div>

        <div className="space-y-3">
          <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium uppercase tracking-wide text-slate-500">
            Available Files
          </div>
          <ul className="space-y-2 text-sm text-slate-700">
            <li className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
              <span>Lab_Report.pdf</span>
              <span className="text-xs text-slate-400">PDF</span>
            </li>
            <li className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
              <span>Scan_Result.jpg</span>
              <span className="text-xs text-slate-400">Image</span>
            </li>
            <li className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
              <span>Discharge_Summary.pdf</span>
              <span className="text-xs text-slate-400">PDF</span>
            </li>
          </ul>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [filters, setFilters] = useState<CaseFilters>({});
  const [filterOptions, setFilterOptions] = useState<FilterOptions | null>(
    null
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [reportsCase, setReportsCase] = useState<CaseRecord | null>(null);

  const hasData = cases.length > 0;

  useEffect(() => {
    let isMounted = true;

    const loadFilterOptions = async () => {
      try {
        const options = await fetchFilterOptions();
        if (isMounted) {
          setFilterOptions(options);
        }
      } catch (err) {
        if (!isMounted) return;
        const message =
          err instanceof Error
            ? err.message
            : "Failed to load filter options from Supabase.";
        setError((prev) => prev ?? message);
      }
    };

    loadFilterOptions();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    const loadCases = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await fetchCases(filters);
        if (!isMounted) return;
        setCases(data);
      } catch (err) {
        if (!isMounted) return;
        const message =
          err instanceof Error ? err.message : "Failed to load cases.";
        setError(message);
        setCases([]);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadCases();

    return () => {
      isMounted = false;
    };
  }, [filters]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(cases.length / ROWS_PER_PAGE));
    if (currentPage > maxPage) {
      setCurrentPage(maxPage);
    }
  }, [cases.length, currentPage]);

  const updateFilter = useCallback(
    (key: keyof CaseFilters, value: string | null) => {
      setFilters((prev) => {
        const next: CaseFilters = { ...prev };
        if (value === null) {
          delete next[key];
        } else {
          next[key] = value;
        }
        return next;
      });
      setCurrentPage(1);
    },
    []
  );

  const resetFilters = useCallback(() => {
    setFilters({});
    setCurrentPage(1);
  }, []);

  const summary: SummaryStats = useMemo(() => {
    const totalCases = cases.length;

    if (!totalCases) {
      return {
        totalCases: 0,
        recoveryRate: 0,
        averageCost: 0,
        averageDuration: 0,
      };
    }

    const recoveredCount = cases.filter(
      (c) => c.outcome?.toLowerCase() === "recovered"
    ).length;

    let costSum = 0;
    let costCount = 0;
    let durationSum = 0;
    let durationCount = 0;

    for (const c of cases) {
      if (typeof c.total_cost_inr === "number") {
        costSum += c.total_cost_inr;
        costCount += 1;
      }

      const duration = calculateDurationDays(
        c.treatment_start_date,
        c.treatment_end_date
      );

      if (duration !== null) {
        durationSum += duration;
        durationCount += 1;
      }
    }

    const recoveryRate =
      totalCases > 0 ? (recoveredCount / totalCases) * 100 : 0;
    const averageCost = costCount > 0 ? costSum / costCount : 0;
    const averageDuration = durationCount > 0 ? durationSum / durationCount : 0;

    return {
      totalCases,
      recoveryRate,
      averageCost,
      averageDuration,
    };
  }, [cases]);

  const paginatedCases = useMemo(() => {
    const start = (currentPage - 1) * ROWS_PER_PAGE;
    return cases.slice(start, start + ROWS_PER_PAGE);
  }, [cases, currentPage]);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(cases.length / ROWS_PER_PAGE)),
    [cases.length]
  );

  const recoveryRateByHospital = useMemo(() => {
    const totals = new Map<string, { recovered: number; total: number }>();

    for (const c of cases) {
      const hospital = c.hospital_name || "Unknown";
      const current = totals.get(hospital) ?? { recovered: 0, total: 0 };
      current.total += 1;
      if (c.outcome?.toLowerCase() === "recovered") {
        current.recovered += 1;
      }
      totals.set(hospital, current);
    }

    const labels = Array.from(totals.keys());
    const data = labels.map((label) => {
      const { recovered, total } = totals.get(label)!;
      return total ? (recovered / total) * 100 : 0;
    });

    return {
      labels,
      datasets: [
        {
          label: "Recovery Rate (%)",
          data,
          backgroundColor: "rgba(37, 99, 235, 0.8)",
          borderRadius: 6,
        },
      ],
    };
  }, [cases]);

  const outcomeDistribution = useMemo(() => {
    const counts = new Map<string, number>();

    for (const c of cases) {
      const outcome = c.outcome || "Unknown";
      counts.set(outcome, (counts.get(outcome) ?? 0) + 1);
    }

    const labels = Array.from(counts.keys());
    const data = labels.map((label) => counts.get(label) ?? 0);

    const colors = [
      "#2563eb",
      "#22c55e",
      "#f97316",
      "#ef4444",
      "#6366f1",
      "#0ea5e9",
    ];

    return {
      labels,
      datasets: [
        {
          data,
          backgroundColor: labels.map(
            (_, index) => colors[index % colors.length]
          ),
          borderWidth: 0,
        },
      ],
    };
  }, [cases]);

  const averageCostByHospital = useMemo(() => {
    const totals = new Map<string, { sum: number; count: number }>();

    for (const c of cases) {
      if (typeof c.total_cost_inr !== "number") continue;
      const hospital = c.hospital_name || "Unknown";
      const current = totals.get(hospital) ?? { sum: 0, count: 0 };
      current.sum += c.total_cost_inr;
      current.count += 1;
      totals.set(hospital, current);
    }

    const labels = Array.from(totals.keys());
    const data = labels.map((label) => {
      const { sum, count } = totals.get(label)!;
      return count ? sum / count : 0;
    });

    return {
      labels,
      datasets: [
        {
          label: "Average Cost (INR)",
          data,
          backgroundColor: "rgba(59, 130, 246, 0.8)",
          borderRadius: 6,
        },
      ],
    };
  }, [cases]);

  const chartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: "bottom" as const,
          labels: {
            boxWidth: 12,
          },
        },
        tooltip: {
          mode: "index" as const,
          intersect: false,
        },
      },
      scales: {
        x: {
          grid: {
            display: false,
          },
          ticks: {
            maxRotation: 45,
            minRotation: 0,
          },
        },
        y: {
          grid: {
            color: "rgba(148, 163, 184, 0.25)",
          },
          beginAtZero: true,
        },
      },
    }),
    []
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 lg:gap-8 lg:py-10">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              MedDecision
            </h1>
            <p className="mt-1 text-sm text-slate-500 sm:text-base">
              Evidence-based medical decision support dashboard powered by
              Supabase.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
              Live cases
            </div>
          </div>
        </header>

        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Filters
            </h2>
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              Reset
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-slate-500">
                Disease
              </label>
              <select
                value={filters.disease ?? ""}
                onChange={(event) =>
                  updateFilter(
                    "disease",
                    event.target.value === "" ? null : event.target.value
                  )
                }
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-xs outline-none ring-blue-100 focus:border-blue-500 focus:ring-2"
              >
                <option value="">All diseases</option>
                {filterOptions?.diseases.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-slate-500">
                Hospital
              </label>
              <select
                value={filters.hospital_name ?? ""}
                onChange={(event) =>
                  updateFilter(
                    "hospital_name",
                    event.target.value === "" ? null : event.target.value
                  )
                }
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-xs outline-none ring-blue-100 focus:border-blue-500 focus:ring-2"
              >
                <option value="">All hospitals</option>
                {filterOptions?.hospitals.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-slate-500">
                Severity
              </label>
              <select
                value={filters.severity ?? ""}
                onChange={(event) =>
                  updateFilter(
                    "severity",
                    event.target.value === "" ? null : event.target.value
                  )
                }
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-xs outline-none ring-blue-100 focus:border-blue-500 focus:ring-2"
              >
                <option value="">All severities</option>
                {filterOptions?.severities.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-slate-500">
                Gender
              </label>
              <select
                value={filters.gender ?? ""}
                onChange={(event) =>
                  updateFilter(
                    "gender",
                    event.target.value === "" ? null : event.target.value
                  )
                }
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-xs outline-none ring-blue-100 focus:border-blue-500 focus:ring-2"
              >
                <option value="">All genders</option>
                {filterOptions?.genders.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-4">
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Total Cases
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900">
              {loading && !hasData ? "…" : summary.totalCases}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Across all active and historical records.
            </p>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Recovery Rate
            </div>
            <div className="mt-2 text-2xl font-semibold text-emerald-600">
              {loading && !hasData
                ? "…"
                : formatPercentage(summary.recoveryRate)}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Cases where outcome is recorded as Recovered.
            </p>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Avg. Treatment Cost
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900">
              {loading && !hasData
                ? "…"
                : summary.averageCost > 0
                ? formatCurrencyInr(summary.averageCost)
                : "N/A"}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Based on cases with recorded total cost in INR.
            </p>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Avg. Duration
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900">
              {loading && !hasData
                ? "…"
                : summary.averageDuration > 0
                ? `${summary.averageDuration.toFixed(1)} days`
                : "N/A"}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              From treatment start to end dates.
            </p>
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 lg:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800">
                Recovery Rate by Hospital
              </h2>
            </div>
            <div className="h-64">
              {hasData ? (
                <Bar data={recoveryRateByHospital} options={chartOptions} />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-slate-400">
                  No data available to display this chart.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800">
                Outcome Distribution
              </h2>
            </div>
            <div className="h-64">
              {hasData ? (
                <Pie
                  data={outcomeDistribution}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        display: true,
                        position: "bottom",
                      },
                    },
                  }}
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-slate-400">
                  No data available to display this chart.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 lg:col-span-3">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800">
                Average Cost by Hospital
              </h2>
            </div>
            <div className="h-64">
              {hasData ? (
                <Bar data={averageCostByHospital} options={chartOptions} />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-slate-400">
                  No data available to display this chart.
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">
                Cases
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Showing clinical cases with treatment details and outcomes.
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-3 rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {loading && !hasData ? (
            <div className="flex h-40 items-center justify-center">
              <div className="flex items-center gap-3 text-sm text-slate-500">
                <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
                Loading cases from Supabase…
              </div>
            </div>
          ) : !hasData ? (
            <div className="flex h-40 items-center justify-center">
              <div className="text-sm text-slate-400">
                No cases found for the selected filters.
              </div>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                      <th className="px-3 py-2">Disease</th>
                      <th className="px-3 py-2">Hospital</th>
                      <th className="px-3 py-2">Age</th>
                      <th className="px-3 py-2">Gender</th>
                      <th className="px-3 py-2">Severity</th>
                      <th className="px-3 py-2">Treatment</th>
                      <th className="px-3 py-2">Duration</th>
                      <th className="px-3 py-2">Cost</th>
                      <th className="px-3 py-2">Outcome</th>
                      <th className="px-3 py-2">Side Effects</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedCases.map((record) => {
                      const duration = calculateDurationDays(
                        record.treatment_start_date,
                        record.treatment_end_date
                      );

                      return (
                        <tr
                          key={record.id}
                          className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60"
                        >
                          <td className="px-3 py-2 align-top font-medium text-slate-900">
                            <div>{record.disease}</div>
                            {record.disease_spec && (
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {record.disease_spec}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 align-top text-slate-700">
                            {record.hospital_name || "—"}
                          </td>
                          <td className="px-3 py-2 align-top text-slate-700">
                            {record.age ?? "—"}
                          </td>
                          <td className="px-3 py-2 align-top text-slate-700">
                            {record.gender ?? "—"}
                          </td>
                          <td className="px-3 py-2 align-top">
                            <span className="inline-flex items-center rounded-full bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200">
                              {record.severity ?? "N/A"}
                            </span>
                          </td>
                          <td className="px-3 py-2 align-top text-slate-700">
                            {record.treatment ?? "—"}
                          </td>
                          <td className="px-3 py-2 align-top text-slate-700">
                            {duration !== null ? `${duration} days` : "N/A"}
                          </td>
                          <td className="px-3 py-2 align-top text-slate-700">
                            {typeof record.total_cost_inr === "number"
                              ? formatCurrencyInr(record.total_cost_inr)
                              : "N/A"}
                          </td>
                          <td className="px-3 py-2 align-top">
                            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-100">
                              {record.outcome ?? "Unknown"}
                            </span>
                          </td>
                          <td className="px-3 py-2 align-top text-slate-700">
                            {record.side_effects ?? "—"}
                          </td>
                          <td className="px-3 py-2 align-top text-right">
                            {record.report_available ? (
                              <button
                                type="button"
                                onClick={() => setReportsCase(record)}
                                className="inline-flex items-center justify-center rounded-full bg-blue-50 px-3 py-1 text-[11px] font-medium text-blue-700 ring-1 ring-blue-100 hover:bg-blue-100"
                              >
                                Show Reports
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                No reports
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 sm:flex-row">
                <div>
                  Showing{" "}
                  <span className="font-medium">
                    {paginatedCases.length ? (currentPage - 1) * ROWS_PER_PAGE + 1 : 0}
                  </span>{" "}
                  –{" "}
                  <span className="font-medium">
                    {(currentPage - 1) * ROWS_PER_PAGE + paginatedCases.length}
                  </span>{" "}
                  of{" "}
                  <span className="font-medium">{cases.length}</span> cases
                </div>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                    className="inline-flex h-8 items-center justify-center rounded-full border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: totalPages }, (_, index) => {
                      const pageNumber = index + 1;
                      const isActive = pageNumber === currentPage;
                      return (
                        <button
                          key={pageNumber}
                          type="button"
                          onClick={() => setCurrentPage(pageNumber)}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium ${
                            isActive
                              ? "bg-blue-600 text-white"
                              : "text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {pageNumber}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={currentPage === totalPages}
                    onClick={() =>
                      setCurrentPage((page) =>
                        page === totalPages ? page : page + 1
                      )
                    }
                    className="inline-flex h-8 items-center justify-center rounded-full border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </main>

      <ReportsModal
        open={Boolean(reportsCase)}
        onClose={() => setReportsCase(null)}
        caseRecord={reportsCase}
      />
    </div>
  );
}

