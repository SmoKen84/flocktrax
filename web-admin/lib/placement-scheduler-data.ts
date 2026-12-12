import { compareBarnOrder } from "@/lib/barn-sort";
import { getSortBySortCode } from "@/lib/barn-sort-settings";
import type { PlacementLifecycleStage } from "@/lib/types";
import { getLastCatchNight } from "@/lib/placement-last-catch";
import { unstable_noStore as noStore } from "next/cache";

import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type PlacementSchedulerFarm = {
  id: string;
  farmName: string;
  farmGroupName: string;
  farmGroupId: string | null;
};

export type PlacementSchedulerBarn = {
  id: string;
  farmId: string;
  barnCode: string;
  isActive: boolean;
};

export type PlacementSchedulerWindow = {
  id: string;
  barnId: string;
  flockId: string;
  placementCode: string;
  flockNumber: number | null;
  lifecycleStage: PlacementLifecycleStage;
  startDate: string;
  endDate: string;
  blockedThrough: string;
  actualEndDate: string | null;
  farmId: string;
  isFuture: boolean;
  isActive: boolean;
  isComplete: boolean;
  flockIsInBarn: boolean;
  headCount: number | null;
  femaleCount: number | null;
  maleCount: number | null;
  femalePlacedDate: string | null;
  malePlacedDate: string | null;
  breedMales: string | null;
  breedFemales: string | null;
  lh1Date: string | null;
  lh2Date: string | null;
  lh3Date: string | null;
  feedDropCount: number;
  feedDropLbs: number;
  feedOrderCount: number;
  feedOrderLbs: number;
};

export type PlacementSchedulerSettings = {
  growOutDays: number;
  nextPlaceOffsetDays: number;
  allowHistoricalEntry: boolean;
};

export type PlacementSchedulerUnassignedFlock = {
  id: string;
  flockId: string;
  placementCode: string;
  flockNumber: number | null;
  previousFarmId: string;
  previousFarmName: string;
  previousBarnId: string;
  previousBarnCode: string;
  previousStartDate: string | null;
  previousEndDate: string | null;
  unassignedAt: string | null;
  feedDropCount: number;
  feedDropLbs: number;
  feedOrderCount: number;
  feedOrderLbs: number;
  barnFeedInventoryLbs: number;
  barnFeedBinCount: number;
  barnFeedLastSyncAt: string | null;
};

export type PlacementSchedulerBreed = {
  id: string;
  code: string;
  breedName: string;
  sex: string | null;
  label: string;
  isActive: boolean;
};

export type PlacementSchedulerBundle = {
  farms: PlacementSchedulerFarm[];
  barnsByFarmId: Record<string, PlacementSchedulerBarn[]>;
  windowsByBarnId: Record<string, PlacementSchedulerWindow[]>;
  recommendedStartByBarnId: Record<string, string>;
  settings: PlacementSchedulerSettings;
  breeds: PlacementSchedulerBreed[];
  unassignedFlocks: PlacementSchedulerUnassignedFlock[];
};

type FarmRow = {
  id: string;
  farm_name: string | null;
  farm_group_name: string | null;
  farm_group_id: string | null;
};

type BarnRow = {
  id: string;
  farm_id: string;
  barn_code: string | null;
  sort_code: string | null;
  is_active: boolean | null;
};

type FlockRow = {
  id: string;
  farm_id: string;
  flock_number: number | null;
  date_placed: string | null;
  female_date_placed: string | null;
  male_date_placed: string | null;
  max_date: string | null;
  is_active: boolean | null;
  is_complete: boolean | null;
  is_in_barn: boolean | null;
  start_cnt_females: number | null;
  start_cnt_males: number | null;
  breed_males: string | null;
  breed_females: string | null;
};

type PlacementRow = {
  id: string;
  farm_id: string;
  barn_id: string;
  flock_id: string;
  lifecycle_stage: PlacementLifecycleStage | null;
  date_removed: string | null;
  is_active: boolean | null;
  placement_key: string | null;
  lh1_date: string | null;
  lh2_date: string | null;
  lh3_date: string | null;
  active_start: string | null;
  active_end: string | null;
  last_catch_previous_end: string | null;
  unassigned_at: string | null;
};

type PlatformSettingRow = {
  name: string | null;
  value: string | number | null;
  is_active: boolean | null;
};

type AppSettingRow = {
  group: string | null;
  name: string | null;
  value: string | number | null;
};

type BreedRow = {
  id: string;
  code: string | null;
  breed_name: string | null;
  sex: string | null;
  is_active: boolean | null;
};

type BreedSpecRow = {
  geneticname: string | null;
  breedid: string | null;
  is_active: boolean | null;
};

type FeedDropRow = {
  placement_id: string | null;
  queued_from_placement_id: string | null;
  drop_weight: number | null;
};

type FeedOrderCommitmentRow = {
  placement_id: string | null;
  unassigned_from_placement_id: string | null;
  ordered_lbs: number | null;
  received_lbs: number | null;
};

type FeedBinInventoryRow = {
  barn_id: string;
  binsentry_last_inventory_lbs: number | null;
  binsentry_last_sync_at: string | null;
};

function normalize(value: string | null | undefined) {
  return (value ?? "").trim();
}

function normalizeBreedText(value: string | null | undefined) {
  return normalize(value).replace(/\s+/g, "").toLowerCase();
}

function normalizeBreedSex(value: string | null | undefined) {
  const normalized = normalize(value).toLowerCase();
  if (!normalized) {
    return null;
  }
  if (normalized.startsWith("m")) {
    return "male";
  }
  if (normalized.startsWith("f")) {
    return "female";
  }
  if (normalized.startsWith("u")) {
    return "unsexed";
  }
  return normalized;
}

function slugBreedCode(breedName: string, sex: string | null) {
  const breedSlug = normalize(breedName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const sexSlug = sex ? sex.toLowerCase().replace(/[^a-z0-9]+/g, "-") : "unsexed";
  return `${breedSlug}-${sexSlug}`;
}

function parsePositiveNumber(value: string | number | null | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function addDays(dateString: string, days: number) {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function maxDate(a: string, b: string) {
  return a > b ? a : b;
}



export async function getPlacementSchedulerBundle(): Promise<PlacementSchedulerBundle> {
  noStore();

  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return {
      farms: [],
      barnsByFarmId: {},
      windowsByBarnId: {},
      recommendedStartByBarnId: {},
      settings: {
        growOutDays: 63,
        nextPlaceOffsetDays: 14,
        allowHistoricalEntry: false,
      },
      breeds: [],
      unassignedFlocks: [],
    };
  }

  const [farmsResult, barnsResult, flocksResult, placementsResult, platformSettingsResult, appSettingsResult, breedsResult, breedSpecsResult, feedBinsResult] = await Promise.all([
    supabase.from("farms_ui").select("id,farm_name,farm_group_name,farm_group_id").order("farm_name"),
    supabase.from("barns").select("id,farm_id,barn_code,sort_code,is_active"),
    supabase
      .from("flocks")
      .select("id,farm_id,flock_number,date_placed,female_date_placed,male_date_placed,max_date,is_active,is_complete,is_in_barn,start_cnt_females,start_cnt_males,breed_males,breed_females")
      .order("date_placed", { ascending: false }),
    supabase
      .from("placements")
      .select("id,farm_id,barn_id,flock_id,lifecycle_stage,date_removed,is_active,placement_key,lh1_date,lh2_date,lh3_date,active_start,active_end,last_catch_previous_end,unassigned_at")
      .order("created_at", { ascending: false }),
    supabase.schema("platform").from("settings").select("name,value,is_active").limit(50),
    supabase.from("app_settings").select("group,name,value"),
    supabase.from("breeds").select("id,code,breed_name,sex,is_active").order("breed_name"),
    supabase.from("stdbreedspec").select("geneticname,breedid,is_active").eq("is_active", true),
    supabase.from("feedbins").select("barn_id,binsentry_last_inventory_lbs,binsentry_last_sync_at"),
  ]);

  const farmRows = ((farmsResult.data ?? []) as FarmRow[]).sort((a, b) =>
    (a.farm_group_name ?? "").localeCompare(b.farm_group_name ?? "", undefined, { numeric: true }) ||
    (a.farm_name ?? "").localeCompare(b.farm_name ?? "", undefined, { numeric: true }));
  const useSortCode = await getSortBySortCode();
  const compareBarnRows = (left: Pick<BarnRow, "sort_code" | "barn_code">, right: Pick<BarnRow, "sort_code" | "barn_code">) => compareBarnOrder(left, right, useSortCode);
  const barnRows = ((barnsResult.data ?? []) as BarnRow[]).sort((left, right) => {
    const farmCompare = String(left.farm_id).localeCompare(String(right.farm_id));
    return farmCompare !== 0 ? farmCompare : compareBarnRows(left, right);
  });
  const flockRows = (flocksResult.data ?? []) as FlockRow[];
  const placementRows = (placementsResult.data ?? []) as PlacementRow[];
  const placementIds = placementRows.map((row) => row.id);
  const [directFeedDropsResult, queuedFeedDropsResult, feedOrdersResult, unassignedFeedOrdersResult] = placementIds.length
    ? await Promise.all([
        supabase
          .from("feed_drops")
          .select("placement_id,queued_from_placement_id,drop_weight")
          .in("placement_id", placementIds),
        supabase
          .from("feed_drops")
          .select("placement_id,queued_from_placement_id,drop_weight")
          .in("queued_from_placement_id", placementIds),
        supabase
          .from("feed_order_commitments")
          .select("placement_id,unassigned_from_placement_id,ordered_lbs,received_lbs")
          .in("placement_id", placementIds)
          .neq("status", "cancelled"),
        supabase
          .from("feed_order_commitments")
          .select("placement_id,unassigned_from_placement_id,ordered_lbs,received_lbs")
          .in("unassigned_from_placement_id", placementIds)
          .neq("status", "cancelled"),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
        { data: [], error: null },
        { data: [], error: null },
      ];

  if (directFeedDropsResult.error || queuedFeedDropsResult.error || feedOrdersResult.error || unassignedFeedOrdersResult.error) {
    throw new Error(
      directFeedDropsResult.error?.message ??
        queuedFeedDropsResult.error?.message ??
        feedOrdersResult.error?.message ??
        unassignedFeedOrdersResult.error?.message ??
        "Placement feed associations could not be loaded.",
    );
  }

  const directFeedDropRows = (directFeedDropsResult.data ?? []) as FeedDropRow[];
  const queuedFeedDropRows = (queuedFeedDropsResult.data ?? []) as FeedDropRow[];
  const feedOrderRows = (feedOrdersResult.data ?? []) as FeedOrderCommitmentRow[];
  const unassignedFeedOrderRows = (unassignedFeedOrdersResult.data ?? []) as FeedOrderCommitmentRow[];
  const feedBinRows = (feedBinsResult.data ?? []) as FeedBinInventoryRow[];
  const platformSettingRows = (platformSettingsResult.data ?? []) as PlatformSettingRow[];
  const appSettingRows = (appSettingsResult.data ?? []) as AppSettingRow[];
  const breedRows = (breedsResult.data ?? []) as BreedRow[];
  const breedSpecRows = (breedSpecsResult.data ?? []) as BreedSpecRow[];

  let growOutDays = 63;
  let nextPlaceOffsetDays = 14;
  let allowHistoricalEntry = false;
  let explicitGrowOutDays: number | null = null;
  let explicitNextPlaceOffsetDays: number | null = null;

  const applySetting = (rowName: string | null | undefined, rowValue: string | number | null | undefined) => {
    const name = normalize(rowName).toLowerCase();
    const rawValue = String(rowValue ?? "").trim().toLowerCase();

    if (["growout_days", "grow_out_days", "growoutdays", "max_days"].includes(name)) {
      const parsedValue = parsePositiveNumber(rowValue);
      if (parsedValue) {
        growOutDays = parsedValue;
        explicitGrowOutDays = parsedValue;
      }
    }

    if (["next_place_date", "nextplacedate", "next_place_days"].includes(name)) {
      const parsedValue = parsePositiveNumber(rowValue);
      if (parsedValue) {
        nextPlaceOffsetDays = parsedValue;
        explicitNextPlaceOffsetDays = parsedValue;
      }
    }

    if (["allow_historical_entry", "historical_entry", "historical_mode", "history_backfill"].includes(name)) {
      allowHistoricalEntry = ["1", "true", "yes", "on"].includes(rawValue);
    }
  };

  for (const row of platformSettingRows) {
    if (row.is_active === false) {
      continue;
    }
    applySetting(row.name, row.value);
  }

  // Preserve compatibility with the long-lived general settings table.
  // If the same setting exists in both places, app_settings wins because
  // that is where operators have historically maintained these values.
  for (const row of appSettingRows) {
    applySetting(row.name, row.value);
  }

  if (explicitGrowOutDays === null && explicitNextPlaceOffsetDays !== null) {
    growOutDays = explicitNextPlaceOffsetDays;
  }

  const existingBreedKeys = new Set(
    breedRows
      .filter((row) => row.is_active !== false)
      .map((row) => `${normalizeBreedText(row.breed_name)}::${normalizeBreedSex(row.sex) ?? "unsexed"}`),
  );

  const missingBreedRows = Array.from(
    new Map(
      breedSpecRows
        .map((row) => {
          const breedName = normalize(row.geneticname);
          const sex = normalizeBreedSex(row.breedid) ?? "unsexed";
          if (!breedName) {
            return null;
          }
          const key = `${normalizeBreedText(breedName)}::${sex}`;
          if (existingBreedKeys.has(key)) {
            return null;
          }
          return [
            key,
            {
              breed_name: breedName,
              sex,
              code: slugBreedCode(breedName, sex),
              is_active: true,
            },
          ] as const;
        })
        .filter(Boolean) as Array<
        readonly [
          string,
          {
            breed_name: string;
            sex: string;
            code: string;
            is_active: true;
          },
        ]
      >,
    ).values(),
  );

  let effectiveBreedRows = breedRows;
  if (missingBreedRows.length > 0) {
    const insertedBreedsResult = await supabase
      .from("breeds")
      .insert(missingBreedRows)
      .select("id,code,breed_name,sex,is_active")
      .order("breed_name");

    if (!insertedBreedsResult.error && insertedBreedsResult.data) {
      effectiveBreedRows = [...breedRows, ...(insertedBreedsResult.data as BreedRow[])];
    }
  }

  const flockById = new Map(flockRows.map((row) => [row.id, row]));
  const farmNameById = new Map(farmRows.map((row) => [row.id, normalize(row.farm_name) || "Unnamed Farm"]));
  const barnById = new Map(barnRows.map((row) => [row.id, row]));
  const feedInventoryByBarnId = feedBinRows.reduce<
    Map<string, { inventoryLbs: number; binCount: number; lastSyncAt: string | null }>
  >((inventoryByBarn, row) => {
    const inventoryLbs = Math.max(0, row.binsentry_last_inventory_lbs ?? 0);
    const current = inventoryByBarn.get(row.barn_id) ?? { inventoryLbs: 0, binCount: 0, lastSyncAt: null };
    inventoryByBarn.set(row.barn_id, {
      inventoryLbs: current.inventoryLbs + inventoryLbs,
      binCount: current.binCount + (inventoryLbs > 0 ? 1 : 0),
      lastSyncAt:
        !current.lastSyncAt || (row.binsentry_last_sync_at && row.binsentry_last_sync_at > current.lastSyncAt)
          ? row.binsentry_last_sync_at
          : current.lastSyncAt,
    });
    return inventoryByBarn;
  }, new Map());
  const today = new Date().toISOString().slice(0, 10);

  const unassignedFlocks = placementRows
    .filter((row) => row.lifecycle_stage === "unassigned")
    .map<PlacementSchedulerUnassignedFlock>((row) => {
      const flock = flockById.get(row.flock_id);
      const barn = barnById.get(row.barn_id);
      const feedDrops = queuedFeedDropRows.filter((drop) => drop.queued_from_placement_id === row.id);
      const feedOrders = unassignedFeedOrderRows.filter((order) => order.unassigned_from_placement_id === row.id);
      const barnFeedInventory = feedInventoryByBarnId.get(row.barn_id) ?? {
        inventoryLbs: 0,
        binCount: 0,
        lastSyncAt: null,
      };
      return {
        id: row.id,
        flockId: row.flock_id,
        placementCode: normalize(row.placement_key) || String(flock?.flock_number ?? "Unassigned flock"),
        flockNumber: flock?.flock_number ?? null,
        previousFarmId: row.farm_id,
        previousFarmName: farmNameById.get(row.farm_id) ?? "Previous farm",
        previousBarnId: row.barn_id,
        previousBarnCode: normalize(barn?.barn_code) || "Previous barn",
        previousStartDate: normalize(row.active_start) || normalize(flock?.date_placed) || null,
        previousEndDate: normalize(row.active_end) || normalize(flock?.max_date) || null,
        unassignedAt: row.unassigned_at,
        feedDropCount: feedDrops.length,
        feedDropLbs: feedDrops.reduce((sum, drop) => sum + Math.abs(drop.drop_weight ?? 0), 0),
        feedOrderCount: feedOrders.length,
        feedOrderLbs: feedOrders.reduce(
          (sum, order) => sum + Math.max((order.ordered_lbs ?? 0) - (order.received_lbs ?? 0), 0),
          0,
        ),
        barnFeedInventoryLbs: barnFeedInventory.inventoryLbs,
        barnFeedBinCount: barnFeedInventory.binCount,
        barnFeedLastSyncAt: barnFeedInventory.lastSyncAt,
      };
    })
    .sort((left, right) =>
      (left.previousStartDate ?? "9999-12-31").localeCompare(right.previousStartDate ?? "9999-12-31") ||
      left.placementCode.localeCompare(right.placementCode),
    );

  const windowsByBarnId = placementRows.reduce<Record<string, PlacementSchedulerWindow[]>>((acc, row) => {
    if (row.lifecycle_stage === "unassigned") {
      return acc;
    }
    const flock = flockById.get(row.flock_id);
    const startDate = normalize(flock?.date_placed) || normalize(row.active_start);
    if (!startDate) {
      return acc;
    }

    const projectedEnd = normalize(row.date_removed) || normalize(flock?.max_date) || normalize(row.active_end) || addDays(startDate, growOutDays);
    const flockIsInBarn = flock?.is_in_barn === true;
    const isFuture = startDate > today;
    const isActive = row.is_active !== false && !row.date_removed && flockIsInBarn;
    const isCanceled = row.lifecycle_stage === "canceled";
    const isComplete = !isCanceled && (row.lifecycle_stage === "archived" || flock?.is_complete === true);
    const directFeedDrops = directFeedDropRows.filter((drop) => drop.placement_id === row.id);
    const queuedFeedDrops = queuedFeedDropRows.filter(
      (drop) => drop.queued_from_placement_id === row.id && drop.placement_id !== row.id,
    );
    const feedOrders = feedOrderRows.filter((order) => order.placement_id === row.id);
    const window: PlacementSchedulerWindow = {
      id: row.id,
      barnId: row.barn_id,
      flockId: row.flock_id,
      placementCode: normalize(row.placement_key) || `${flock?.flock_number ?? "?"}`,
      flockNumber: flock?.flock_number ?? null,
      lifecycleStage: row.lifecycle_stage ?? "scheduled",
      startDate,
      endDate: projectedEnd,
      blockedThrough: normalize(row.date_removed) || getLastCatchNight(row) || projectedEnd,
      actualEndDate: normalize(row.date_removed) || null,
      farmId: row.farm_id || flock?.farm_id || "",
      isFuture,
      isActive,
      isComplete,
      flockIsInBarn,
      headCount:
        typeof flock?.start_cnt_females === "number" || typeof flock?.start_cnt_males === "number"
          ? (flock?.start_cnt_females ?? 0) + (flock?.start_cnt_males ?? 0)
          : null,
      femaleCount: flock?.start_cnt_females ?? null,
      maleCount: flock?.start_cnt_males ?? null,
      femalePlacedDate: normalize(flock?.female_date_placed) || null,
      malePlacedDate: normalize(flock?.male_date_placed) || null,
      breedMales: normalize(flock?.breed_males) || null,
      breedFemales: normalize(flock?.breed_females) || null,
      lh1Date: normalize(row.lh1_date) || null,
      lh2Date: normalize(row.lh2_date) || null,
      lh3Date: normalize(row.lh3_date) || null,
      feedDropCount: directFeedDrops.length + queuedFeedDrops.length,
      feedDropLbs: [...directFeedDrops, ...queuedFeedDrops].reduce(
        (sum, drop) => sum + Math.abs(drop.drop_weight ?? 0),
        0,
      ),
      feedOrderCount: feedOrders.length,
      feedOrderLbs: feedOrders.reduce(
        (sum, order) => sum + Math.max((order.ordered_lbs ?? 0) - (order.received_lbs ?? 0), 0),
        0,
      ),
    };

    acc[row.barn_id] ??= [];
    acc[row.barn_id].push(window);
    return acc;
  }, {});

  const recommendedStartByBarnId = Object.fromEntries(
    Object.entries(windowsByBarnId).map(([barnId, windows]) => {
      const latestPredictedStart = windows
        .filter((window) => window.lifecycleStage !== "canceled")
        .reduce((latest, window) => maxDate(latest, addDays(window.startDate, nextPlaceOffsetDays)), today);
      return [barnId, latestPredictedStart];
    }),
  );

  return {
    farms: farmRows.map((row) => ({
      id: row.id,
      farmName: normalize(row.farm_name) || "Unnamed Farm",
      farmGroupName: normalize(row.farm_group_name) || "Ungrouped",
      farmGroupId: row.farm_group_id,
    })),
    barnsByFarmId: barnRows.reduce<Record<string, PlacementSchedulerBarn[]>>((acc, row) => {
      const barn: PlacementSchedulerBarn = {
        id: row.id,
        farmId: row.farm_id,
        barnCode: normalize(row.barn_code) || "Barn",
        isActive: row.is_active !== false,
      };

      acc[row.farm_id] ??= [];
      acc[row.farm_id].push(barn);
      return acc;
    }, {}),
    windowsByBarnId,
    recommendedStartByBarnId,
    settings: {
      growOutDays,
      nextPlaceOffsetDays,
      allowHistoricalEntry,
    },
    breeds: effectiveBreedRows
      .filter((row) => row.is_active !== false)
      .map((row) => {
        const breedName = normalize(row.breed_name) || "Breed";
        const sex = normalizeBreedSex(row.sex);
        return {
          id: row.id,
          code: normalize(row.code),
          breedName,
          sex,
          label: sex ? `${breedName} (${sex[0].toUpperCase()}${sex.slice(1)})` : breedName,
          isActive: row.is_active !== false,
        };
      }),
    unassignedFlocks,
  };
}
