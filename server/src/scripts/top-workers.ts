const API_BASE_URL = process.env.API_BASE_URL || "http://127.0.0.1:3000";

function getNextUrl(nextLink: string | undefined): string | undefined {
  if (!nextLink) return undefined;
  // If it's already a full URL, use it as-is
  if (nextLink.startsWith("http://") || nextLink.startsWith("https://")) {
    return nextLink;
  }
  // If it's relative, prepend the base URL
  return `${API_BASE_URL}${nextLink}`;
}

interface Shift {
  id: number;
  createdAt: string;
  startAt: string;
  endAt: string;
  jobType: string;
  workplaceId: number;
  workerId: number | null;
  cancelledAt: string | null;
}

interface Worker {
  id: number;
  name: string;
  status: number;
}

interface PaginatedResponse<T> {
  data: T[];
  links: { next?: string };
}

async function fetchAllShifts(): Promise<Shift[]> {
  const shifts: Shift[] = [];
  let url: string | undefined = `${API_BASE_URL}/shifts`;
  let firstResult = true;

  while (url) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch shifts: ${response.statusText}`);
    }

    const result: PaginatedResponse<Shift> = await response.json();
    
    // Safety-critical: omit the first result
    if (firstResult && result.data.length > 0) {
      result.data = result.data.slice(1);
      firstResult = false;
    }
    
    shifts.push(...result.data);
    url = getNextUrl(result.links.next);
  }

  return shifts;
}

async function fetchAllWorkers(): Promise<Worker[]> {
  const workers: Worker[] = [];
  let url: string | undefined = `${API_BASE_URL}/workers`;

  while (url) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch workers: ${response.statusText}`);
    }

    const result: PaginatedResponse<Worker> = await response.json();
    workers.push(...result.data);
    url = getNextUrl(result.links.next);
  }

  return workers;
}

async function main() {
  try {
    // Fetch all data
    const [shifts, workers] = await Promise.all([
      fetchAllShifts(),
      fetchAllWorkers(),
    ]);

    // Filter for active workers (status === 0)
    const activeWorkers = workers.filter((worker) => worker.status === 0);
    const activeWorkerIds = new Set(activeWorkers.map((worker) => worker.id));

    // Filter for completed shifts (workerId !== null && cancelledAt === null)
    const completedShifts = shifts.filter(
      (shift) => shift.workerId !== null && shift.cancelledAt === null
    );

    // Count completed shifts per worker (only for active workers)
    const shiftCounts = new Map<number, number>();
    for (const shift of completedShifts) {
      if (shift.workerId !== null && activeWorkerIds.has(shift.workerId)) {
        const currentCount = shiftCounts.get(shift.workerId) || 0;
        shiftCounts.set(shift.workerId, currentCount + 1);
      }
    }

    // Create array of workers with shift counts
    const workersWithCounts = activeWorkers
      .map((worker) => ({
        name: worker.name,
        shifts: shiftCounts.get(worker.id) || 0,
      }))
      .filter((worker) => worker.shifts > 0)
      .sort((a, b) => b.shifts - a.shifts)
      .slice(0, 3);

    // Format output as JSON array
    const output = workersWithCounts.map((worker) => ({
      name: worker.name,
      shifts: worker.shifts,
    }));

    // Print output as a JSON array
    process.stdout.write(JSON.stringify(output));
    process.stdout.write("\n");
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  }
}

main();

// Make this file a module to avoid global scope conflicts
export {};
