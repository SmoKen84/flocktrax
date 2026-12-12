import { RedirectSaveErrorDialog } from "@/components/save-error-dialog";
import { canManagePlacementLifecycle } from "@/lib/placement-lifecycle-access";
import { getBarnOrder } from "@/lib/barn-sort-settings";
import type { ReactNode } from "react";
import Link from "next/link";

import {
  cancelScheduledPlacementAction,
  deleteScheduledPlacementAction,
  reassignUnassignedPlacementAction,
  unassignScheduledPlacementAction,
  updatePlacementAction,
} from "@/app/admin/placements/new/actions";
import { CancelScheduledPlacementControl } from "@/app/admin/placements/new/cancel-scheduled-placement-control";
import { PlacementMonthPicker } from "@/app/admin/placements/new/placement-month-picker";
import { SchedulePlacementForm } from "@/app/admin/placements/new/schedule-placement-form";
import { SchedulerFilters } from "@/app/admin/placements/new/scheduler-filters";
import { UnassignFlockButton } from "@/app/admin/placements/new/unassign-flock-button";
import { PageHeader } from "@/components/page-header";
import { getUserAccessBundle, resolveRoleTemplate } from "@/lib/access-control";
import { getAppSettingTextValues, getPlatformScreenTextValues } from "@/lib/platform-content";
import { getPlacementSchedulerBundle } from "@/lib/placement-scheduler-data";

type NewPlacementPageProps = {
  searchParams?: Promise<{
    mode?: string | string[];
    farm_group?: string | string[];
    farm?: string | string[];
    barn?: string | string[];
    placement?: string | string[];
    cleared?: string | string[];
    date?: string | string[];
    month?: string | string[];
    notice?: string | string[];
    error?: string | string[];
  }>;
};

export default async function NewPlacementPage({ searchParams }: NewPlacementPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const selectedModeParam = readParam(params?.mode);
  const selectedFarmGroupParam = readParam(params?.farm_group);
  const selectedFarmParam = readParam(params?.farm);
  const selectedBarnParam = readParam(params?.barn);
  const selectedPlacementParam = readParam(params?.placement);
  const clearedSelection = readParam(params?.cleared) === "1";
  const selectedDateParam = readParam(params?.date);
  const selectedMonthParam = readParam(params?.month);
  const notice = readParam(params?.notice);
  const error = readParam(params?.error);
  const mode = selectedModeParam === "blocked" ? "blocked" : "placements";
  const [bundle, accessBundle, screenTextValues, appTextValues] = await Promise.all([
    getPlacementSchedulerBundle(),
    getUserAccessBundle(),
    getPlatformScreenTextValues([
      "placement_wizard_title",
      "placement_wizard_desc",
      "calendar_farm_view",
      "calendar_barn_view",
    ]),
    getAppSettingTextValues(["flock_history_title"]),
  ]);
  const actingUser = accessBundle.users.find((user) => user.id === accessBundle.actingUserId) ?? accessBundle.users[0] ?? null;
  const actingRole = actingUser ? resolveRoleTemplate(accessBundle.roles, actingUser.role) : null;
  const canSeeAllFarms = allowsGlobalSchedulerScope(actingRole?.key ?? null);
  const accessibleFarmIds = new Set(
    actingUser?.memberships
      .filter((membership) => membership.scopeType === "farm")
      .map((membership) => membership.scopeId) ?? [],
  );
  const accessibleFarmGroupIds = new Set(
    actingUser?.memberships
      .filter((membership) => membership.scopeType === "farm_group")
      .map((membership) => membership.scopeId) ?? [],
  );
  const primaryAccessibleFarmGroupId =
    actingUser?.memberships.find((membership) => membership.scopeType === "farm_group")?.scopeId ??
    (accessibleFarmGroupIds.size === 1 ? Array.from(accessibleFarmGroupIds)[0] : null);
  const visibleFarmsPool = canSeeAllFarms
    ? bundle.farms
    : bundle.farms.filter((farm) => accessibleFarmIds.has(farm.id) || (farm.farmGroupId && accessibleFarmGroupIds.has(farm.farmGroupId)));
  const visibleFarmIds = new Set(visibleFarmsPool.map((farm) => farm.id));
  const visibleUnassignedFlocks = bundle.unassignedFlocks.filter((flock) => visibleFarmIds.has(flock.previousFarmId));
  const barnOrder = await getBarnOrder();
  const allVisibleBarns = visibleFarmsPool.flatMap((farm) => bundle.barnsByFarmId[farm.id] ?? []);
  const allVisibleWindows = allVisibleBarns.flatMap((barn) => bundle.windowsByBarnId[barn.id] ?? []);
  const farmGroupOptions = Array.from(
    new Map(
      visibleFarmsPool
        .filter((farm) => farm.farmGroupId)
        .map((farm) => [farm.farmGroupId as string, farm.farmGroupName]),
    ).entries(),
  )
    .map(([id, label]) => ({ id, label }))
    .sort((left, right) => left.label.localeCompare(right.label));
  const selectedPlacementAnywhere = allVisibleWindows.find((window) => window.id === selectedPlacementParam) ?? null;
  const selectedBarnAnywhere =
    allVisibleBarns.find((barn) => barn.id === selectedBarnParam) ??
    allVisibleBarns.find((barn) => barn.id === selectedPlacementAnywhere?.barnId) ??
    null;
  const selectedFarm =
    (selectedFarmParam && selectedFarmParam !== "all"
      ? visibleFarmsPool.find((farm) => farm.id === selectedFarmParam) ?? null
      : null) ??
    (selectedBarnAnywhere
      ? visibleFarmsPool.find((farm) => farm.id === selectedBarnAnywhere.farmId) ?? null
      : null) ??
    (selectedPlacementAnywhere
      ? visibleFarmsPool.find((farm) => farm.id === selectedPlacementAnywhere.farmId) ?? null
      : null);
  const explicitFarmGroupScopeId =
    selectedFarmGroupParam ??
    selectedFarm?.farmGroupId ??
    (mode === "placements" && primaryAccessibleFarmGroupId ? primaryAccessibleFarmGroupId : null) ??
    (selectedFarmParam === "all" && visibleFarmsPool.length > 0 && Array.from(new Set(visibleFarmsPool.map((farm) => farm.farmGroupId ?? "__ungrouped__"))).length === 1
      ? visibleFarmsPool[0]?.farmGroupId ?? "__ungrouped__"
      : null);
  const scopedFarmGroupFarms =
    explicitFarmGroupScopeId === null
      ? []
      : visibleFarmsPool.filter((farm) => (farm.farmGroupId ?? "__ungrouped__") === explicitFarmGroupScopeId);
  const canUseAllFarmsScope = visibleFarmsPool.length > 0;
  const farmOptions =
    mode === "placements" && explicitFarmGroupScopeId
      ? visibleFarmsPool.filter((farm) => (farm.farmGroupId ?? "__ungrouped__") === explicitFarmGroupScopeId)
      : visibleFarmsPool;
  const wantsAllFarms =
    mode === "placements" && canUseAllFarmsScope && (!selectedFarmParam || selectedFarmParam === "all");
  const scopedFarms =
    mode === "placements"
      ? wantsAllFarms
        ? explicitFarmGroupScopeId
          ? scopedFarmGroupFarms
          : visibleFarmsPool
        : selectedFarm
          ? [selectedFarm]
          : []
      : selectedFarm
        ? [selectedFarm]
        : [];
  const visibleBarns = scopedFarms.flatMap((farm) => bundle.barnsByFarmId[farm.id] ?? []);
  const farmWindows = visibleBarns.flatMap((barn) => bundle.windowsByBarnId[barn.id] ?? []);
  const selectedPlacementById = farmWindows.find((window) => window.id === selectedPlacementParam) ?? selectedPlacementAnywhere ?? null;
  const selectedBarn =
    visibleBarns.find((barn) => barn.id === selectedBarnParam) ??
    visibleBarns.find((barn) => barn.id === selectedPlacementById?.barnId) ??
    null;
  const selectedFarmForEditor =
    selectedFarm ??
    (selectedPlacementById ? visibleFarmsPool.find((farm) => farm.id === selectedPlacementById.farmId) ?? null : null) ??
    (selectedBarn ? scopedFarms.find((farm) => farm.id === selectedBarn.farmId) ?? null : null);
  const selectedDate =
    (clearedSelection ? null : selectedDateParam) ??
    selectedPlacementById?.startDate ??
    null;
  const selectedMonth = selectedMonthParam ?? (selectedDate ? selectedDate.slice(0, 7) : new Date().toISOString().slice(0, 7));
  const windows = selectedBarn ? bundle.windowsByBarnId[selectedBarn.id] ?? [] : [];
  const recommendedStartDate = selectedBarn ? bundle.recommendedStartByBarnId[selectedBarn.id] ?? null : null;
  const calendar = buildCalendar(selectedMonth, windows, selectedDate, recommendedStartDate);
  const monthlyPlacementStarts = visibleBarns
    .flatMap((barn) =>
      (bundle.windowsByBarnId[barn.id] ?? []).map((window) => ({
        ...window,
        barnCode: barn.barnCode,
      })),
    )
    .filter((window) => window.startDate.startsWith(selectedMonth))
    .sort((left, right) => (barnOrder.get(left.barnId) ?? Infinity) - (barnOrder.get(right.barnId) ?? Infinity) || left.startDate.localeCompare(right.startDate));
  const farmCalendar = buildFarmCalendar(selectedMonth, monthlyPlacementStarts, selectedDate, selectedBarn?.id ?? null);
  const heroTitle = screenTextValues.get("placement_wizard_title") || "Schedule flock placements on a real barn calendar.";
  const heroBody =
    screenTextValues.get("placement_wizard_desc") ||
    "Choose a farm and barn, review the blocked grow-out windows, then click the next open date to create the flock and placement together.";
  const farmViewText =
    screenTextValues.get("calendar_farm_view") ||
    "Displays all placement dates for all barns on a single calendar.";
  const barnViewText =
    screenTextValues.get("calendar_barn_view") ||
    "Displays the blocked grow-out windows for the selected barn on one calendar.";
  const allFarmsContextLabel =
    wantsAllFarms && explicitFarmGroupScopeId && scopedFarms[0] ? `${scopedFarms[0].farmGroupName} · All Farms` : "All Farms";
  const allFarmsSelectorLabel =
    canUseAllFarmsScope && explicitFarmGroupScopeId && scopedFarms[0] ? `All Farms (${scopedFarms[0].farmGroupName})` : "All Farms";
  const calendarContextTitle: ReactNode =
    mode === "placements"
      ? wantsAllFarms && scopedFarms[0]
        ? explicitFarmGroupScopeId
        ? (
            <>
              <span>{scopedFarms[0].farmGroupName}</span>
              <br />
              <span>All Farms</span>
            </>
          )
          : "All Farms"
        : selectedFarm?.farmName ?? "No farm selected"
      : selectedBarn?.barnCode ?? "No barn selected";
  const calendarContextMeta =
    mode === "placements"
      ? `(${monthlyPlacementStarts.length} placement${monthlyPlacementStarts.length === 1 ? "" : "s"})`
      : `(${windows.length} scheduled window${windows.length === 1 ? "" : "s"})`;
  const nextPlaceOffsetDays = bundle.settings.nextPlaceOffsetDays;
  const allowHistoricalEntry = bundle.settings.allowHistoricalEntry;
  const getNextPlaceDate = (startDate: string) => addDays(startDate, nextPlaceOffsetDays);
  const buildHref = (options: {
    mode?: "blocked" | "placements";
    farmGroup?: string | null;
    farm?: string | null;
    barn?: string | null;
    placement?: string | null;
    date?: string | null;
    month?: string | null;
  } = {}) => {
    const query = new URLSearchParams();
    const nextMode = options.mode ?? mode;
    const farmGroup = options.farmGroup === undefined ? (wantsAllFarms ? explicitFarmGroupScopeId : selectedFarmForEditor?.farmGroupId ?? explicitFarmGroupScopeId) : options.farmGroup;
    const farm = options.farm === undefined ? (wantsAllFarms ? "all" : selectedFarm?.id ?? null) : options.farm;
    const barn = options.barn === undefined ? selectedBarn?.id ?? null : options.barn;
    const placement = options.placement === undefined ? selectedPlacementById?.id ?? null : options.placement;
    const date = options.date === undefined ? selectedDate || null : options.date;
    const month = options.month === undefined ? selectedMonth : options.month;

    query.set("mode", nextMode);
    if (farmGroup) query.set("farm_group", farmGroup);
    if (farm) query.set("farm", farm);
    if (barn) query.set("barn", barn);
    if (placement) query.set("placement", placement);
    if (date) query.set("date", date);
    if (month) query.set("month", month);

    const search = query.toString();
    return search ? `/admin/placements/new?${search}` : "/admin/placements/new";
  };

  const selectedPlacement =
    selectedPlacementById ??
    (selectedDate && selectedBarn
      ? mode === "placements"
        ? windows.find((window) => selectedDate === window.startDate) ?? null
        : windows.find((window) => selectedDate >= window.startDate && selectedDate <= window.blockedThrough) ?? null
      : null);
  const canManageSelectedLifecycle = selectedPlacement ? await canManagePlacementLifecycle(selectedPlacement.farmId) : false;
  const canCancelSelectedPlacement = Boolean(
    canManageSelectedLifecycle &&
    selectedPlacement &&
      !selectedPlacement.flockIsInBarn &&
      !selectedPlacement.actualEndDate &&
      (selectedPlacement.lifecycleStage === "scheduled" || selectedPlacement.lifecycleStage === "awaiting_arrival"),
  );
  const selectedPlacementIsCanceled = selectedPlacement?.lifecycleStage === "canceled";
  const selectedPlacementIsClosed = selectedPlacement?.lifecycleStage === "archived";
  const selectedPlacementIsReadOnly = selectedPlacementIsCanceled || selectedPlacementIsClosed;
  const canDeleteSelectedPlacement = Boolean(
    canCancelSelectedPlacement &&
      selectedPlacement &&
      selectedPlacement.feedDropCount === 0 &&
      selectedPlacement.feedOrderCount === 0,
  );
  const cancellationTargets = selectedPlacement
    ? bundle.farms
        .flatMap((farm) =>
          (bundle.barnsByFarmId[farm.id] ?? []).flatMap((barn) =>
            (bundle.windowsByBarnId[barn.id] ?? []).map((window) => ({
              ...window,
              farmName: farm.farmName,
              barnCode: barn.barnCode,
            })),
          ),
        )
        .filter(
          (window) =>
             window.id !== selectedPlacement.id &&
             window.startDate > selectedPlacement.startDate &&
             !window.actualEndDate &&
            !window.flockIsInBarn &&
            (window.lifecycleStage === "scheduled" || window.lifecycleStage === "awaiting_arrival") &&
            window.barnId === selectedPlacement.barnId,
        )
        .sort(
          (left, right) => {
            const leftRank = getCancellationTargetRank(selectedPlacement, left);
            const rightRank = getCancellationTargetRank(selectedPlacement, right);
            return (
              leftRank - rightRank ||
              left.startDate.localeCompare(right.startDate) ||
              left.farmName.localeCompare(right.farmName) ||
              (barnOrder.get(left.barnId) ?? Infinity) - (barnOrder.get(right.barnId) ?? Infinity)
            );
          },
        )
    : [];
  cancellationTargets.splice(1); // Feed always follows the immediate next placement in this barn.
  const suggestedCancellationTargetId = cancellationTargets[0]?.id ?? null;
  const todayIso = new Date().toISOString().slice(0, 10);
  const selectedDateIsPast = Boolean(selectedDate && selectedDate < todayIso);
  const canCreateForSelectedDate = Boolean(selectedBarn && selectedDate && (!selectedDateIsPast || allowHistoricalEntry));
  const canManagePlacementState = isSuperAdminRole(actingRole?.key ?? null);

  const maleBreedOptions = bundle.breeds.filter((breed) => !breed.sex || breed.sex === "male" || breed.sex === "unsexed");
  const femaleBreedOptions = bundle.breeds.filter((breed) => !breed.sex || breed.sex === "female" || breed.sex === "unsexed");
  const historyReportLabel = appTextValues.get("flock_history_title")?.value || "History Report";

  return (
    <>
      <PageHeader
        eyebrow="Placement Scheduler"
        title={heroTitle}
        body={heroBody}
      />

      <RedirectSaveErrorDialog />
      {error ? (
        <div className="placement-scheduler-feedback" data-tone="danger">
          <span className="status-pill" data-tone="danger">Error</span>
          <p>{error}</p>
        </div>
      ) : null}
      {notice ? (
        <div className="placement-scheduler-feedback" data-tone="good">
          <span className="status-pill" data-tone="good">Saved</span>
          <p>{decodeURIComponent(notice)}</p>
        </div>
      ) : null}

      {visibleUnassignedFlocks.length > 0 ? (
        <section className="panel table-card placement-unassigned-queue" aria-label="Unassigned flocks">
          <div className="section-header">
            <div>
              <p className="eyebrow">Action Required</p>
              <h2>{`Unassigned Flocks (${visibleUnassignedFlocks.length})`}</h2>
              <p className="hero-body">
                These flocks are not reserving a barn or date block. Assign each one when its destination is ready.
              </p>
            </div>
            <span className="status-pill" data-tone="warn">Needs Assignment</span>
          </div>
          <div className="table-wrap placement-unassigned-table-wrap">
            <table className="placement-unassigned-table">
              <thead>
                <tr>
                  <th>Flock</th>
                  <th>Previous Assignment</th>
                  <th>Previous Dates</th>
                  <th>Barn-Held Feed</th>
                  <th>New Barn And Date</th>
                </tr>
              </thead>
              <tbody>
                {visibleUnassignedFlocks.map((flock) => {
                  const flockLabel = flock.flockNumber === null ? "Unassigned flock" : String(flock.flockNumber);

                  return (
                    <tr key={flock.id}>
                      <td>
                        <strong>{flockLabel}</strong>
                        <small className="table-subtitle">Unassigned; no calendar capacity reserved</small>
                      </td>
                      <td>{`${flock.previousFarmName} · Barn ${flock.previousBarnCode}`}</td>
                      <td>{`${formatDateLabel(flock.previousStartDate)} – ${formatDateLabel(flock.previousEndDate)}`}</td>
                      <td>
                        {flock.barnFeedInventoryLbs > 0 ? (
                          <>
                            <strong>{`${formatWhole(flock.barnFeedInventoryLbs)} lbs in ${flock.barnFeedBinCount} bin${flock.barnFeedBinCount === 1 ? "" : "s"}`}</strong>
                            <small className="table-subtitle">Current inventory remains with the previous barn</small>
                            {flock.feedDropCount || flock.feedOrderCount ? (
                              <small className="table-subtitle">
                                {`${flock.feedDropCount} linked drop${flock.feedDropCount === 1 ? "" : "s"}; ${flock.feedOrderCount} linked order${flock.feedOrderCount === 1 ? "" : "s"}`}
                              </small>
                            ) : null}
                          </>
                        ) : flock.feedDropCount || flock.feedOrderCount ? (
                          `${flock.feedDropCount} drop${flock.feedDropCount === 1 ? "" : "s"} · ${formatWhole(flock.feedDropLbs)} lbs; ${flock.feedOrderCount} order${flock.feedOrderCount === 1 ? "" : "s"}`
                        ) : (
                          "No barn inventory detected"
                        )}
                      </td>
                      <td>
                        <form action={reassignUnassignedPlacementAction} className="placement-unassigned-assign-form">
                          <input name="placement_id" type="hidden" value={flock.id} />
                          <input name="placement_code" type="hidden" value={flockLabel} />
                          <select aria-label={`New barn for ${flockLabel}`} name="destination" required>
                            <option value="">Choose farm and barn</option>
                            {allVisibleBarns.filter((barn) => barn.isActive).map((barn) => {
                              const farm = visibleFarmsPool.find((candidate) => candidate.id === barn.farmId);
                              return (
                                <option key={barn.id} value={`${barn.farmId}|${barn.id}`}>
                                  {`${farm?.farmName ?? "Farm"} · Barn ${barn.barnCode}`}
                                </option>
                              );
                            })}
                          </select>
                          <input
                            aria-label={`New placement date for ${flockLabel}`}
                            defaultValue={flock.previousStartDate ?? new Date().toISOString().slice(0, 10)}
                            name="start_date"
                            type="date"
                            required
                          />
                          <button className="button" type="submit">Assign</button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="placement-scheduler-layout" data-mode={mode}>
        <article className="card placement-scheduler-calendar-card">
          <div className="placement-scheduler-toolbar">
            <SchedulerFilters
              allowAllFarms={canUseAllFarmsScope}
              allFarmsLabel={canUseAllFarmsScope ? allFarmsSelectorLabel : "Choose a farm"}
              barns={visibleBarns.map((barn) => ({ id: barn.id, label: barn.barnCode }))}
              fallbackFarmId={selectedFarmForEditor?.id ?? scopedFarms[0]?.id ?? ""}
              farmGroups={farmGroupOptions}
              farms={farmOptions.map((farm) => ({ id: farm.id, label: farm.farmName }))}
              mode={mode}
              modeDescription={mode === "placements" ? farmViewText : barnViewText}
              selectedFarmGroupId={explicitFarmGroupScopeId ?? ""}
              selectedBarnId={selectedBarn?.id ?? ""}
              selectedFarmId={wantsAllFarms ? "all" : selectedFarm?.id ?? ""}
              selectedMonth={selectedMonth}
              showBarnSelector={mode === "blocked"}
            />
          </div>

          <div className="placement-scheduler-calendar-header">
            <Link className="button-ghost placement-scheduler-nav-button" href={buildHref({ month: calendar.previousMonth, date: null, placement: null })}>
              Prev
            </Link>
            <div className="placement-scheduler-calendar-heading">
              <p className="placement-scheduler-calendar-context">{calendarContextTitle}</p>
              <p className="placement-scheduler-calendar-meta">{calendarContextMeta}</p>
              <div className="placement-scheduler-calendar-title-row">
                <h2>{calendar.title}</h2>
                <PlacementMonthPicker
                  barnId={selectedBarn?.id ?? null}
                  date={selectedDate ?? null}
                  farmGroupId={explicitFarmGroupScopeId}
                  farmId={wantsAllFarms ? "all" : selectedFarm?.id ?? null}
                  mode={mode}
                  month={selectedMonth}
                  placementId={selectedPlacementById?.id ?? null}
                />
              </div>
            </div>
            <Link className="button-ghost placement-scheduler-nav-button" href={buildHref({ month: calendar.nextMonth, date: null, placement: null })}>
              Next
            </Link>
          </div>

          <div className="placement-scheduler-weekdays">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>

          {mode === "placements" ? (
            <div className="placement-scheduler-calendar-grid placement-scheduler-calendar-grid-farm">
              {farmCalendar.days.map((day) => {
                const dayContent = (
                  <>
                    <span className="placement-scheduler-day-number">{day.dayNumber}</span>
                    {day.items.length > 0 || day.secondaryArrivals.length > 0 ? (
                      <div className="placement-scheduler-day-stack placement-scheduler-day-stack-farm">
                        {day.items.map((item) =>
                          day.items.length === 1 ? (
                            <span
                              className="placement-scheduler-board-code"
                              data-active={item.isActive}
                              data-canceled={item.lifecycleStage === "canceled"}
                              data-tone={item.tone}
                              data-selected={selectedBarn?.id === item.barnId && selectedDate === day.date}
                              key={item.id}
                            >
                              <strong>{item.placementCode}</strong>
                              {item.lifecycleStage === "canceled" ? <small>Canceled</small> : null}
                            </span>
                          ) : (
                            <Link
                              className="placement-scheduler-board-code"
                              data-active={item.isActive}
                              data-canceled={item.lifecycleStage === "canceled"}
                              data-tone={item.tone}
                              data-selected={selectedBarn?.id === item.barnId && selectedDate === day.date}
                              href={buildHref({
                                mode: item.isFuture ? "blocked" : "placements",
                                farm: item.farmId,
                                barn: item.barnId,
                                placement: item.id,
                                date: day.date,
                              })}
                              key={item.id}
                            >
                              <strong>{item.placementCode}</strong>
                              {item.lifecycleStage === "canceled" ? <small>Canceled</small> : null}
                            </Link>
                          ),
                        )}
                        {day.secondaryArrivals.map((badge) => (
                          <span className="placement-scheduler-day-pill placement-scheduler-day-pill-detail" data-active={badge.isActive} data-tone={badge.tone} key={badge.id}>
                            <strong>{badge.label}</strong>
                            <small>{formatWhole(badge.birdCount)} birds</small>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="placement-scheduler-board-empty">No start</span>
                    )}
                  </>
                );

                return day.items.length === 1 ? (
                  <Link
                    className="placement-scheduler-day placement-scheduler-day-farm"
                    data-current-month={day.isCurrentMonth}
                    data-selected={day.isSelected}
                    data-blocked="true"
                    data-active={day.isActive}
                    data-tone={day.tone}
                    href={buildHref({
                      mode: day.items[0]?.isFuture ? "blocked" : "placements",
                      farm: day.items[0]?.farmId ?? null,
                      barn: day.items[0]?.barnId ?? null,
                      placement: day.items[0]?.id ?? null,
                      date: day.date,
                    })}
                    key={day.date}
                  >
                    {dayContent}
                  </Link>
                ) : (
                  <div
                    className="placement-scheduler-day placement-scheduler-day-farm"
                    data-current-month={day.isCurrentMonth}
                    data-selected={day.isSelected}
                    data-blocked={day.items.length > 0 ? "true" : "false"}
                    data-active={day.isActive}
                    data-tone={day.tone}
                    key={day.date}
                  >
                    {dayContent}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="placement-scheduler-calendar-grid">
              {calendar.days.map((day) => {
                const content = (
                  <>
                    <span className="placement-scheduler-day-number">{day.dayNumber}</span>
                    {day.hasLiveHaulScheduled ? <span className="placement-scheduler-day-lh-flag">LH</span> : null}
                    {day.items.length > 0 || day.secondaryArrivals.length > 0 ? (
                      <div className="placement-scheduler-day-stack">
                        {day.items.slice(0, 2).map((item) => (
                          <span
                            className="placement-scheduler-day-pill"
                            data-active={item.isActive}
                            data-canceled={item.lifecycleStage === "canceled"}
                            data-tone={item.tone}
                            key={item.id}
                          >
                            {item.lifecycleStage === "canceled" ? `${item.placementCode} | Canceled` : item.placementCode}
                          </span>
                        ))}
                        {day.items.length > 2 ? <span className="placement-scheduler-day-more">+{day.items.length - 2}</span> : null}
                        {day.secondaryArrivals.slice(0, 2).map((badge) => (
                          <span className="placement-scheduler-day-pill placement-scheduler-day-pill-detail" data-active={badge.isActive} data-tone={badge.tone} key={badge.id}>
                            <strong>{badge.label}</strong>
                            <small>{formatWhole(badge.birdCount)} birds</small>
                          </span>
                        ))}
                      </div>
                    ) : day.isRecommended ? (
                      <span className="placement-scheduler-day-recommend">Recommended</span>
                    ) : (
                      <span className="placement-scheduler-day-open">Open</span>
                    )}
                  </>
                );

                return day.isBlocked ? (
                  <div
                    className="placement-scheduler-day"
                    data-current-month={day.isCurrentMonth}
                    data-selected={day.isSelected}
                    data-blocked="true"
                    data-recommended={day.isRecommended}
                    data-active={day.isActive}
                    data-tone={day.tone}
                    key={day.date}
                  >
                    {content}
                  </div>
                ) : (
                  <Link
                    className="placement-scheduler-day"
                    data-current-month={day.isCurrentMonth}
                    data-selected={day.isSelected}
                    data-blocked="false"
                    data-recommended={day.isRecommended}
                    data-active={day.isActive}
                    data-tone={day.tone}
                    href={buildHref({ date: day.date, placement: null })}
                    key={day.date}
                  >
                    {content}
                  </Link>
                );
              })}
            </div>
          )}
        </article>

        <article className="card placement-scheduler-side-card">
          <div className="section-header">
            <div>
              <p className="eyebrow">{mode === "placements" ? "Farm View" : "Schedule Placement"}</p>
              <h2>{mode === "placements" ? "Farm placement editor" : selectedDate ? "Choose a date" : "Choose a date"}</h2>
            </div>
          </div>

          {mode === "placements" ? (
            <div className="placement-scheduler-mode-stack">
              {selectedPlacement ? (
                <form action={updatePlacementAction} className="placement-scheduler-form" key={`farm-edit-${selectedPlacement.id}`}>
                  <input name="mode" type="hidden" value={mode} />
                  <input name="farm_id" type="hidden" value={selectedFarmForEditor?.id ?? selectedPlacement.farmId ?? ""} />
                  <input name="barn_id" type="hidden" value={selectedBarn?.id ?? ""} />
                  <input name="placement_id" type="hidden" value={selectedPlacement.id} />
                  <input name="flock_id" type="hidden" value={selectedPlacement.flockId} />
                  <input name="flock_number" type="hidden" value={selectedPlacement.flockNumber ?? ""} />
                    <input name="selected_date" type="hidden" value={selectedDate ?? ""} />
                  <input name="month" type="hidden" value={selectedMonth} />

                  <div className="helper-banner">
                    {selectedPlacementIsCanceled
                      ? `${selectedPlacement.placementCode} was canceled. Authorized managers can use Reinstate Flock to review dates and feed before restoring it.`
                      : `Editing ${selectedPlacement.placementCode} from the farm board. You can update counts, flock dates, and actual live-haul dates without leaving this calendar.`}
                  </div>

                  <div className="form-grid">
                    <div className="placement-scheduler-identity-row">
                      <div className="placement-scheduler-identity-card">
                        <span>Placement Key</span>
                        <strong>{selectedPlacement.placementCode}</strong>
                      </div>
                      <div className="placement-scheduler-identity-card placement-scheduler-identity-card-date">
                        <span>Placed Date</span>
                        <strong>{formatDateLabel(selectedPlacement.startDate)}</strong>
                      </div>
                    </div>
                    <label className="field">
                      <span>Placed Date</span>
                      <input defaultValue={selectedPlacement.startDate} name="date_placed" type="date" required />
                    </label>
                    <label className="field">
                      <span>Projected End</span>
                      <input defaultValue={selectedPlacement.endDate} name="max_date" type="date" />
                    </label>
                    <label className="field">
                      <span>Date Removed</span>
                      <input defaultValue={selectedPlacement.actualEndDate ?? ""} name="date_removed" type="date" />
                    </label>
                    {canManagePlacementState && !selectedPlacementIsReadOnly ? (
                      <label className="field">
                        <span>Placement State</span>
                        <select defaultValue={getEditablePlacementLifecycleStage(selectedPlacement)} name="placement_lifecycle_stage">
                          {PLACEMENT_LIFECYCLE_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}
                    <div className="placement-scheduler-sex-grid">
                      <div className="placement-scheduler-sex-card">
                        <label className="field">
                          <span>Start Males</span>
                          <input
                            className="placement-scheduler-start-input"
                            defaultValue={selectedPlacement.maleCount ?? ""}
                            name="start_cnt_males"
                            type="number"
                          />
                        </label>
                        <label className="field placement-scheduler-sex-date-field">
                          <input
                            aria-label="Male Placement Date"
                            className="placement-scheduler-date-input"
                            defaultValue={selectedPlacement.malePlacedDate ?? selectedPlacement.startDate}
                            name="male_date_placed"
                            type="date"
                          />
                        </label>
                      </div>
                      <div className="placement-scheduler-sex-card">
                        <label className="field">
                          <span>Start Females</span>
                          <input
                            className="placement-scheduler-start-input"
                            defaultValue={selectedPlacement.femaleCount ?? ""}
                            name="start_cnt_females"
                            type="number"
                          />
                        </label>
                        <label className="field placement-scheduler-sex-date-field">
                          <input
                            aria-label="Female Placement Date"
                            className="placement-scheduler-date-input"
                            defaultValue={selectedPlacement.femalePlacedDate ?? selectedPlacement.startDate}
                            name="female_date_placed"
                            type="date"
                          />
                        </label>
                      </div>
                    </div>
                    <label className="field">
                      <span>Breed Males</span>
                      <select defaultValue={selectedPlacement.breedMales ?? ""} name="breed_males">
                        <option value=""></option>
                        {maleBreedOptions.map((breed) => (
                          <option key={breed.id} value={breed.id}>
                            {breed.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span>Breed Females</span>
                      <select defaultValue={selectedPlacement.breedFemales ?? ""} name="breed_females">
                        <option value=""></option>
                        {femaleBreedOptions.map((breed) => (
                          <option key={breed.id} value={breed.id}>
                            {breed.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="placement-scheduler-projection">
                    <span>Placement Editor</span>
                    <strong>{`${selectedPlacement.placementCode} - ${selectedBarn?.barnCode ?? "Barn"}`}</strong>
                    <p>
                      Once the live-haul dates are entered here, we can promote them into the calendar display next so the board reads beyond simple placement starts.
                    </p>
                  </div>

                  <div className="placement-scheduler-form-actions">
                    {canShowPlacementHistoryReport(selectedPlacement) ? (
                      <Link
                        className="button-secondary"
                        href={`/admin/flocks/${selectedPlacement.flockId}/report`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        {historyReportLabel}
                      </Link>
                    ) : null}
                    {!selectedPlacementIsReadOnly ? (
                      <button className="button" type="submit">
                        Save Placement
                      </button>
                    ) : null}
                    {selectedPlacementIsCanceled && canManageSelectedLifecycle ? <Link className="button" href={`/admin/placements/${selectedPlacement.id}/reinstate`}>Reinstate Flock</Link> : null}
                    {canCancelSelectedPlacement ? (
                      <UnassignFlockButton action={unassignScheduledPlacementAction} placementCode={selectedPlacement.placementCode} />
                    ) : null}
                    {canCancelSelectedPlacement ? (
                      <CancelScheduledPlacementControl
                        action={cancelScheduledPlacementAction}
                        feedDropCount={selectedPlacement.feedDropCount}
                        feedDropLbs={selectedPlacement.feedDropLbs}
                        feedOrderCount={selectedPlacement.feedOrderCount}
                        feedOrderLbs={selectedPlacement.feedOrderLbs}
                        placementCode={selectedPlacement.placementCode}
                        suggestedTargetId={suggestedCancellationTargetId}
                        targets={cancellationTargets}
                      />
                    ) : null}
                    {canDeleteSelectedPlacement ? (
                      <button
                        className="button button-ghost"
                        formAction={deleteScheduledPlacementAction}
                        type="submit"
                      >
                        Delete Scheduled Flock
                      </button>
                    ) : null}
                  </div>
                </form>
                ) : (
                <>
                  <div className="helper-banner">
                    Farm View gives you the month-at-a-glance picture. Click any placement key on the calendar to open that flock and placement in the editor here on the right.
                  </div>

                  <div className="placement-scheduler-window-list">
                    <div className="section-header">
                      <div>
                        <p className="eyebrow">Month Recap</p>
                        <h3>{wantsAllFarms ? allFarmsContextLabel : selectedFarm ? `${selectedFarm.farmName} barns` : "No farm selected"}</h3>
                      </div>
                    </div>
                    <div className="placement-scheduler-recap-table">
                      <div className="placement-scheduler-recap-row placement-scheduler-recap-row-head placement-scheduler-recap-row-wide">
                        <span>Flock</span>
                        <span>Place Date</span>
                        <span>Next Place</span>
                        <span>Barn</span>
                      </div>
                      {monthlyPlacementStarts.length > 0 ? (
                        monthlyPlacementStarts.map((window) => (
                          <Link
                            className="placement-scheduler-recap-row placement-scheduler-recap-row-wide placement-scheduler-recap-link"
                            href={buildHref({
                              mode: "placements",
                              barn: window.barnId,
                              placement: window.id,
                              date: window.startDate,
                            })}
                              key={`${window.id}-farm-recap`}
                            >
                              <span>{window.placementCode}</span>
                              <span>{window.startDate}</span>
                              <span>{getNextPlaceDate(window.startDate)}</span>
                              <span>{window.barnCode}</span>
                            </Link>
                          ))
                      ) : (
                        <p className="meta-copy">No placement starts fall in this month for the selected scope.</p>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : selectedPlacement && selectedPlacement.isFuture ? (
            <form action={updatePlacementAction} className="placement-scheduler-form" key={`future-edit-${selectedPlacement.id}`}>
              <input name="mode" type="hidden" value={mode} />
              <input name="farm_id" type="hidden" value={selectedFarmForEditor?.id ?? selectedPlacement.farmId ?? ""} />
              <input name="barn_id" type="hidden" value={selectedBarn?.id ?? ""} />
              <input name="placement_id" type="hidden" value={selectedPlacement.id} />
              <input name="flock_id" type="hidden" value={selectedPlacement.flockId} />
              <input name="flock_number" type="hidden" value={selectedPlacement.flockNumber ?? ""} />
                <input name="selected_date" type="hidden" value={selectedDate ?? ""} />
              <input name="month" type="hidden" value={selectedMonth} />

              <div className="helper-banner">
                {selectedPlacementIsCanceled
                  ? `${selectedPlacement.placementCode} was canceled. Authorized managers can use Reinstate Flock to review dates and feed before restoring it.`
                  : "This flock is still scheduled for a future barn turn. Use the scheduler fields below to move the planned date or adjust the projected grow-out window before the flock goes live."}
              </div>

              <div className="form-grid">
                <div className="placement-scheduler-identity-row">
                  <div className="placement-scheduler-identity-card">
                    <span>Placement Key</span>
                    <strong>{selectedPlacement.placementCode}</strong>
                  </div>
                  <div className="placement-scheduler-identity-card placement-scheduler-identity-card-date">
                    <span>Selected Barn</span>
                    <strong>{selectedBarn?.barnCode ?? "Barn"}</strong>
                  </div>
                </div>
                <label className="field">
                  <span>Placed Date</span>
                  <input defaultValue={selectedPlacement.startDate} name="date_placed" type="date" required />
                </label>
                <label className="field">
                  <span>Projected End</span>
                  <input defaultValue={selectedPlacement.endDate} name="max_date" type="date" />
                </label>
                <label className="field">
                  <span>Date Removed</span>
                  <input defaultValue={selectedPlacement.actualEndDate ?? ""} name="date_removed" type="date" />
                </label>
                {canManagePlacementState && !selectedPlacementIsReadOnly ? (
                  <label className="field">
                    <span>Placement State</span>
                    <select defaultValue={getEditablePlacementLifecycleStage(selectedPlacement)} name="placement_lifecycle_stage">
                      {PLACEMENT_LIFECYCLE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <div className="placement-scheduler-sex-grid">
                  <div className="placement-scheduler-sex-card">
                    <label className="field">
                      <span>Start Males</span>
                      <input
                        className="placement-scheduler-start-input"
                        defaultValue={selectedPlacement.maleCount ?? ""}
                        name="start_cnt_males"
                        type="number"
                      />
                    </label>
                    <label className="field placement-scheduler-sex-date-field">
                      <input
                        aria-label="Male Placement Date"
                        className="placement-scheduler-date-input"
                        defaultValue={selectedPlacement.malePlacedDate ?? selectedPlacement.startDate}
                        name="male_date_placed"
                        type="date"
                      />
                    </label>
                  </div>
                  <div className="placement-scheduler-sex-card">
                    <label className="field">
                      <span>Start Females</span>
                      <input
                        className="placement-scheduler-start-input"
                        defaultValue={selectedPlacement.femaleCount ?? ""}
                        name="start_cnt_females"
                        type="number"
                      />
                    </label>
                    <label className="field placement-scheduler-sex-date-field">
                      <input
                        aria-label="Female Placement Date"
                        className="placement-scheduler-date-input"
                        defaultValue={selectedPlacement.femalePlacedDate ?? selectedPlacement.startDate}
                        name="female_date_placed"
                        type="date"
                      />
                    </label>
                  </div>
                </div>
                <label className="field">
                  <span>Breed Males</span>
                  <select defaultValue={selectedPlacement.breedMales ?? ""} name="breed_males">
                    <option value=""></option>
                    {maleBreedOptions.map((breed) => (
                      <option key={breed.id} value={breed.id}>
                        {breed.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Breed Females</span>
                  <select defaultValue={selectedPlacement.breedFemales ?? ""} name="breed_females">
                    <option value=""></option>
                    {femaleBreedOptions.map((breed) => (
                      <option key={breed.id} value={breed.id}>
                        {breed.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="placement-scheduler-projection">
                <span>Scheduled Placement</span>
                <strong>{`${selectedPlacement.startDate} through ${selectedPlacement.blockedThrough}`}</strong>
                <p>
                  Because this flock is still scheduled in the future, changing the planned placement date here will update the barn calendar reservation.
                </p>
              </div>

              {!selectedPlacementIsReadOnly ? (
                <button className="button" type="submit">
                  Update Scheduled Placement
                </button>
              ) : null}
              {canCancelSelectedPlacement ? (
                <UnassignFlockButton action={unassignScheduledPlacementAction} placementCode={selectedPlacement.placementCode} />
              ) : null}
              {selectedPlacementIsCanceled && canManageSelectedLifecycle ? <Link className="button" href={`/admin/placements/${selectedPlacement.id}/reinstate`}>Reinstate Flock</Link> : null}
              {canCancelSelectedPlacement ? (
                <CancelScheduledPlacementControl
                  action={cancelScheduledPlacementAction}
                  feedDropCount={selectedPlacement.feedDropCount}
                  feedDropLbs={selectedPlacement.feedDropLbs}
                  feedOrderCount={selectedPlacement.feedOrderCount}
                  feedOrderLbs={selectedPlacement.feedOrderLbs}
                  placementCode={selectedPlacement.placementCode}
                  suggestedTargetId={suggestedCancellationTargetId}
                  targets={cancellationTargets}
                />
              ) : null}
              {canDeleteSelectedPlacement ? (
                <button className="button button-ghost" formAction={deleteScheduledPlacementAction} type="submit">
                  Delete Scheduled Flock
                </button>
              ) : null}
            </form>
          ) : selectedPlacement ? (
            <form action={updatePlacementAction} className="placement-scheduler-form" key={`placement-edit-${selectedPlacement.id}`}>
              <input name="mode" type="hidden" value={mode} />
              <input name="farm_id" type="hidden" value={selectedFarmForEditor?.id ?? selectedPlacement.farmId ?? ""} />
              <input name="barn_id" type="hidden" value={selectedBarn?.id ?? ""} />
              <input name="placement_id" type="hidden" value={selectedPlacement.id} />
              <input name="flock_id" type="hidden" value={selectedPlacement.flockId} />
              <input name="flock_number" type="hidden" value={selectedPlacement.flockNumber ?? ""} />
              <input name="selected_date" type="hidden" value={selectedDate ?? ""} />
              <input name="month" type="hidden" value={selectedMonth} />

              <div className="helper-banner">
                {selectedPlacementIsCanceled
                  ? `${selectedPlacement.placementCode} was canceled. Authorized managers can use Reinstate Flock to review dates and feed before restoring it.`
                  : `Editing ${selectedPlacement.placementCode} in barn ${selectedBarn?.barnCode ?? ""}. Use this panel to update the flock profile, schedule dates, and live-haul dates.`}
              </div>

              <div className="form-grid">
                <div className="placement-scheduler-identity-row">
                  <div className="placement-scheduler-identity-card">
                    <span>Placement Key</span>
                    <strong>{selectedPlacement.placementCode}</strong>
                  </div>
                  <div className="placement-scheduler-identity-card placement-scheduler-identity-card-date">
                    <span>Placed Date</span>
                    <strong>{formatDateLabel(selectedPlacement.startDate)}</strong>
                  </div>
                </div>
                <label className="field">
                  <span>Placed Date</span>
                  <input defaultValue={selectedPlacement.startDate} name="date_placed" type="date" required />
                </label>
                <label className="field">
                  <span>Projected End</span>
                  <input defaultValue={selectedPlacement.endDate} name="max_date" type="date" />
                </label>
                <label className="field">
                  <span>Date Removed</span>
                  <input defaultValue={selectedPlacement.actualEndDate ?? ""} name="date_removed" type="date" />
                </label>
                {canManagePlacementState && !selectedPlacementIsReadOnly ? (
                  <label className="field">
                    <span>Placement State</span>
                    <select defaultValue={getEditablePlacementLifecycleStage(selectedPlacement)} name="placement_lifecycle_stage">
                      {PLACEMENT_LIFECYCLE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <div className="placement-scheduler-sex-grid">
                  <div className="placement-scheduler-sex-card">
                    <label className="field">
                      <span>Start Males</span>
                      <input
                        className="placement-scheduler-start-input"
                        defaultValue={selectedPlacement.maleCount ?? ""}
                        name="start_cnt_males"
                        type="number"
                      />
                    </label>
                    <label className="field placement-scheduler-sex-date-field">
                      <input
                        aria-label="Male Placement Date"
                        className="placement-scheduler-date-input"
                        defaultValue={selectedPlacement.malePlacedDate ?? selectedPlacement.startDate}
                        name="male_date_placed"
                        type="date"
                      />
                    </label>
                  </div>
                  <div className="placement-scheduler-sex-card">
                    <label className="field">
                      <span>Start Females</span>
                      <input
                        className="placement-scheduler-start-input"
                        defaultValue={selectedPlacement.femaleCount ?? ""}
                        name="start_cnt_females"
                        type="number"
                      />
                    </label>
                    <label className="field placement-scheduler-sex-date-field">
                      <input
                        aria-label="Female Placement Date"
                        className="placement-scheduler-date-input"
                        defaultValue={selectedPlacement.femalePlacedDate ?? selectedPlacement.startDate}
                        name="female_date_placed"
                        type="date"
                      />
                    </label>
                  </div>
                </div>
                <label className="field">
                  <span>Breed Males</span>
                  <select defaultValue={selectedPlacement.breedMales ?? ""} name="breed_males">
                    <option value=""></option>
                    {maleBreedOptions.map((breed) => (
                      <option key={breed.id} value={breed.id}>
                        {breed.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Breed Females</span>
                  <select defaultValue={selectedPlacement.breedFemales ?? ""} name="breed_females">
                    <option value=""></option>
                    {femaleBreedOptions.map((breed) => (
                      <option key={breed.id} value={breed.id}>
                        {breed.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="placement-scheduler-projection">
                <span>Placement Editor</span>
                <strong>{selectedPlacement.placementCode}</strong>
                <p>
                  This placement is currently {selectedPlacementIsCanceled
                    ? "canceled and retained for audit history"
                    : selectedPlacement.flockIsInBarn || selectedPlacement.isActive
                      ? "live in the barn"
                      : selectedPlacement.isFuture
                        ? "scheduled for a future barn turn"
                        : "awaiting barn arrival or pending cancellation"}.
                </p>
              </div>

              <div className="placement-scheduler-form-actions">
                {canShowPlacementHistoryReport(selectedPlacement) ? (
                  <Link
                    className="button-secondary"
                    href={`/admin/flocks/${selectedPlacement.flockId}/report`}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {historyReportLabel}
                  </Link>
                ) : null}
                {!selectedPlacementIsReadOnly ? (
                  <button className="button" type="submit">
                    Save Placement
                  </button>
                ) : null}
                {canCancelSelectedPlacement ? (
                  <UnassignFlockButton action={unassignScheduledPlacementAction} placementCode={selectedPlacement.placementCode} />
                ) : null}
                {selectedPlacementIsCanceled && canManageSelectedLifecycle ? <Link className="button" href={`/admin/placements/${selectedPlacement.id}/reinstate`}>Reinstate Flock</Link> : null}
                {canCancelSelectedPlacement ? (
                  <CancelScheduledPlacementControl
                    action={cancelScheduledPlacementAction}
                    feedDropCount={selectedPlacement.feedDropCount}
                    feedDropLbs={selectedPlacement.feedDropLbs}
                    feedOrderCount={selectedPlacement.feedOrderCount}
                    feedOrderLbs={selectedPlacement.feedOrderLbs}
                    placementCode={selectedPlacement.placementCode}
                    suggestedTargetId={suggestedCancellationTargetId}
                    targets={cancellationTargets}
                  />
                ) : null}
                {canDeleteSelectedPlacement ? (
                  <button
                    className="button button-ghost"
                    formAction={deleteScheduledPlacementAction}
                    type="submit"
                  >
                    Delete Scheduled Flock
                  </button>
                ) : null}
              </div>
            </form>
          ) : canCreateForSelectedDate ? (
            <SchedulePlacementForm
              barnCode={selectedBarn?.barnCode ?? null}
              defaultGrowOutDays={bundle.settings.growOutDays}
              farmId={selectedFarm?.id ?? ""}
              month={selectedMonth}
              selectedBarnId={selectedBarn?.id ?? ""}
              selectedDate={selectedDate ?? ""}
            />
          ) : (
            <div className="helper-banner">
              {selectedDateIsPast && !allowHistoricalEntry
                ? "Past open dates stay read-only here unless Historical Entry is turned on. Select a scheduled flock to edit it, or choose a current/future open date to create a new placement."
                : selectedDateIsPast && allowHistoricalEntry
                  ? "Historical Entry is on. Past open dates can be used to backfill flock and placement history."
                : "Select a farm, a barn, and then click an open date on the calendar. This first version is focused on visual scheduling and linked record creation."}
            </div>
          )}

          {mode === "blocked" ? (
            <>
              <div className="placement-scheduler-window-list">
                <div className="section-header">
                  <div>
                    <p className="eyebrow">Barn Schedule</p>
                    <h3>{selectedBarn ? `Barn ${selectedBarn.barnCode}` : "No barn selected"}</h3>
                  </div>
                </div>
                {windows.length > 0 ? (
                  <div className="placement-scheduler-recap-table">
                    <div className="placement-scheduler-recap-row placement-scheduler-recap-row-head">
                      <span>Flock</span>
                      <span>St</span>
                      <span>Next Place</span>
                    </div>
                    {windows.slice().sort((left, right) => right.startDate.localeCompare(left.startDate)).map((window) => (
                      <Link
                        className="placement-scheduler-recap-row placement-scheduler-recap-link"
                        data-state={getPlacementStateTone(window)}
                        href={buildHref({
                          barn: window.barnId,
                          placement: window.id,
                          date: window.startDate,
                        })}
                        key={`${window.id}-recap`}
                      >
                        <span className="placement-scheduler-recap-flock-cell">
                          <strong>{window.placementCode}</strong>
                          <small>{formatShortDate(window.startDate)}</small>
                        </span>
                        <span className="placement-scheduler-recap-state">{getPlacementStateLabel(window)}</span>
                        <span>{formatShortDate(getNextPlaceDate(window.startDate))}</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="meta-copy">Scheduled flocks will appear here once placements are created.</p>
                )}
              </div>
            </>
          ) : null}
        </article>
      </section>
    </>
  );
}

type CalendarWindow = {
  id: string;
  barnId?: string;
  farmId?: string;
  flockId: string;
  placementCode: string;
  flockNumber?: number | null;
  startDate: string;
  endDate: string;
  blockedThrough: string;
  actualEndDate?: string | null;
  isActive?: boolean;
  isComplete?: boolean;
  flockIsInBarn?: boolean;
  headCount?: number | null;
  femaleCount?: number | null;
  maleCount?: number | null;
  femalePlacedDate?: string | null;
  malePlacedDate?: string | null;
  breedMales?: string | null;
  breedFemales?: string | null;
  lh1Date?: string | null;
  lh2Date?: string | null;
  lh3Date?: string | null;
  isFuture?: boolean;
  lifecycleStage?: string | null;
  feedDropCount?: number;
  feedDropLbs?: number;
  feedOrderCount?: number;
  feedOrderLbs?: number;
  tone?: number;
};

type SecondaryArrivalBadge = {
  id: string;
  label: string;
  birdCount: number | null;
  tone: number;
  isActive: boolean;
};

function buildSecondaryArrivalBadges(window: CalendarWindow) {
  const badges: SecondaryArrivalBadge[] = [];
  const arrivalMap = new Map<string, number>();

  if (window.lifecycleStage === "canceled") return badges;

  if (window.femalePlacedDate && window.femalePlacedDate > window.startDate && (window.femaleCount ?? 0) > 0) {
    arrivalMap.set(window.femalePlacedDate, (arrivalMap.get(window.femalePlacedDate) ?? 0) + (window.femaleCount ?? 0));
  }

  if (window.malePlacedDate && window.malePlacedDate > window.startDate && (window.maleCount ?? 0) > 0) {
    arrivalMap.set(window.malePlacedDate, (arrivalMap.get(window.malePlacedDate) ?? 0) + (window.maleCount ?? 0));
  }

  for (const [arrivalDate, birdCount] of arrivalMap.entries()) {
    badges.push({
      id: `${window.id}-${arrivalDate}`,
      label: window.placementCode,
      birdCount,
      tone: window.tone ?? 0,
      isActive: Boolean(window.isActive),
    });
  }

  return badges;
}

function buildCalendar(month: string, windows: CalendarWindow[], selectedDate: string | null, recommendedStartDate: string | null) {
  const [year, monthValue] = month.split("-").map(Number);
  const firstDay = new Date(Date.UTC(year, monthValue - 1, 1));
  const firstGridDay = new Date(firstDay);
  firstGridDay.setUTCDate(firstGridDay.getUTCDate() - firstGridDay.getUTCDay());
  const tonedWindows = windows
    .slice()
    .sort((left, right) => left.startDate.localeCompare(right.startDate) || left.placementCode.localeCompare(right.placementCode))
    .map((window, index) => ({
      ...window,
      tone: index % 2,
    }));

  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(firstGridDay);
    date.setUTCDate(firstGridDay.getUTCDate() + index);
    const iso = date.toISOString().slice(0, 10);
    const items = tonedWindows.filter((window) =>
      window.lifecycleStage === "canceled"
        ? iso === window.startDate
        : iso >= window.startDate && iso <= window.blockedThrough,
    );
    const secondaryArrivals = tonedWindows.flatMap((window) => buildSecondaryArrivalBadges(window).filter((badge) => badge.id.endsWith(iso)));
    const hasLiveHaulScheduled = items.some(
      (item) => item.lh1Date === iso || item.lh2Date === iso || item.lh3Date === iso,
    );
    return {
      date: iso,
      dayNumber: date.getUTCDate(),
      isCurrentMonth: date.getUTCMonth() === firstDay.getUTCMonth(),
      isSelected: iso === selectedDate,
      isBlocked: items.length > 0,
      isRecommended: recommendedStartDate === iso,
      isActive: items.some((item) => item.isActive),
      hasLiveHaulScheduled,
      items,
      secondaryArrivals,
      tone: items[0]?.tone ?? 0,
    };
  });

  const previousMonthDate = new Date(Date.UTC(year, monthValue - 2, 1));
  const nextMonthDate = new Date(Date.UTC(year, monthValue, 1));

  return {
    title: firstDay.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
    previousMonth: previousMonthDate.toISOString().slice(0, 7),
    nextMonth: nextMonthDate.toISOString().slice(0, 7),
    days,
  };
}

function buildFarmCalendar(
  month: string,
  windows: Array<CalendarWindow & { barnCode: string }>,
  selectedDate: string | null,
  selectedBarnId: string | null,
) {
  const frame = buildMonthFrame(month);
  const tonedWindows = windows
    .slice()
    .sort((left, right) => left.startDate.localeCompare(right.startDate) || left.placementCode.localeCompare(right.placementCode))
    .map((window, index) => ({
      ...window,
      tone: index % 2,
    }));

  return {
    title: frame.title,
    previousMonth: frame.previousMonth,
    nextMonth: frame.nextMonth,
    days: frame.days.map((day) => {
      const items = tonedWindows.filter((window) => window.startDate === day.date);
      const secondaryArrivals = tonedWindows.flatMap((window) => buildSecondaryArrivalBadges(window).filter((badge) => badge.id.endsWith(day.date)));
      return {
        ...day,
        isSelected: selectedDate === day.date && items.some((item) => item.barnId === selectedBarnId),
        isActive: items.some((item) => item.isActive),
        tone: items[0]?.tone ?? 0,
        items,
        secondaryArrivals,
      };
    }),
  };
}

function buildMonthFrame(month: string) {
  const [year, monthValue] = month.split("-").map(Number);
  const firstDay = new Date(Date.UTC(year, monthValue - 1, 1));
  const firstGridDay = new Date(firstDay);
  firstGridDay.setUTCDate(firstGridDay.getUTCDate() - firstGridDay.getUTCDay());
  const previousMonthDate = new Date(Date.UTC(year, monthValue - 2, 1));
  const nextMonthDate = new Date(Date.UTC(year, monthValue, 1));

  return {
    title: firstDay.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
    previousMonth: previousMonthDate.toISOString().slice(0, 7),
    nextMonth: nextMonthDate.toISOString().slice(0, 7),
    days: Array.from({ length: 42 }, (_, index) => {
      const date = new Date(firstGridDay);
      date.setUTCDate(firstGridDay.getUTCDate() + index);
      return {
        date: date.toISOString().slice(0, 10),
        dayNumber: date.getUTCDate(),
        isCurrentMonth: date.getUTCMonth() === firstDay.getUTCMonth(),
      };
    }),
  };
}

function readParam(value?: string | string[]) {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

function addDays(dateString: string, days: number) {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function formatWhole(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "--";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}

function formatDateLabel(dateString: string | null | undefined) {
  if (!dateString) return "Not set";

  const [year, month, day] = dateString.split("-");
  if (!year || !month || !day) return dateString;
  return `${month}/${day}/${year}`;
}

function formatShortDate(dateString: string | null | undefined) {
  if (!dateString) return "--";
  const [year, month, day] = dateString.split("-");
  if (!year || !month || !day) return dateString;
  return `${month}/${day}/${year.slice(-2)}`;
}

function getPlacementStateLabel(window: {
  lifecycleStage?: string | null;
  isFuture?: boolean;
  isComplete?: boolean;
  isActive?: boolean;
  flockIsInBarn?: boolean;
}) {
  if (window.lifecycleStage === "canceled") return "Canceled";
  if (window.lifecycleStage === "waiting_closeout" || window.lifecycleStage === "closeout_submitted") return "Closeout Pending";
  if (window.isComplete) return "Closed";
  if (window.isActive || window.flockIsInBarn) return "Active";
  if (window.isFuture) return "Scheduled";
  return "Awaiting";
}

function getPlacementStateTone(window: {
  lifecycleStage?: string | null;
  isFuture?: boolean;
  isComplete?: boolean;
  isActive?: boolean;
  flockIsInBarn?: boolean;
}) {
  if (window.lifecycleStage === "canceled") return "canceled";
  if (window.isComplete) return "closed";
  if (window.isActive || window.flockIsInBarn) return "active";
  if (window.isFuture) return "scheduled";
  return "interim";
}

function canShowPlacementHistoryReport(window: {
  flockId?: string | null;
  flockIsInBarn?: boolean;
  isComplete?: boolean;
  actualEndDate?: string | null;
}) {
  return Boolean(window.flockId && (window.flockIsInBarn || window.isComplete || window.actualEndDate));
}

const PLACEMENT_LIFECYCLE_OPTIONS = [
  { value: "scheduled", label: "Scheduled" },
  { value: "awaiting_arrival", label: "Awaiting Arrival" },
  { value: "in_barn_growing", label: "In Barn Growing" },
  { value: "waiting_closeout", label: "Closeout Pending" },
  { value: "closeout_submitted", label: "Closeout Submitted" },
] as const;

function getEditablePlacementLifecycleStage(window: {
  lifecycleStage?: string | null;
  isComplete?: boolean;
  isActive?: boolean;
  flockIsInBarn?: boolean;
  isFuture?: boolean;
}) {
  if (window.lifecycleStage) return window.lifecycleStage;
  if (window.isComplete) return "archived";
  if (window.isActive || window.flockIsInBarn) return "in_barn_growing";
  if (window.isFuture) return "scheduled";
  return "awaiting_arrival";
}

function isSuperAdminRole(roleKey: string | null) {
  const normalized = String(roleKey ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  return normalized === "super_admin" || normalized === "superadmin" || normalized.includes("super");
}

function allowsGlobalSchedulerScope(roleKey: string | null) {
  const normalized = String(roleKey ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  return (
    normalized === "super_admin" ||
    normalized === "superadmin" ||
    normalized === "admin" ||
    normalized.includes("super") ||
    normalized.includes("integrator") ||
    normalized.includes("grower") ||
    normalized.includes("group")
  );
}

function getCancellationTargetRank(
  source: { barnId: string; farmId: string; startDate: string },
  target: { barnId: string; farmId: string; startDate: string },
) {
  const isLater = target.startDate > source.startDate;
  if (target.barnId === source.barnId && isLater) return 0;
  if (target.farmId === source.farmId && isLater) return 1;
  if (isLater) return 2;
  if (target.barnId === source.barnId) return 3;
  if (target.farmId === source.farmId) return 4;
  return 5;
}
