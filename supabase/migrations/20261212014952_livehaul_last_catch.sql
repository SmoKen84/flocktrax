alter table public.livehaul_schedule
  add column last_catch boolean not null default false;

alter table public.placements
  add column last_catch_previous_end date;

comment on column public.livehaul_schedule.last_catch is
  'Marks the final catch night. A non-cancelled final catch sets the placement end to the following day.';
comment on column public.placements.last_catch_previous_end is
  'Planning end to restore if the final catch is removed. Infinity represents an originally open-ended window.';

create unique index livehaul_schedule_one_last_catch
  on public.livehaul_schedule (placement_id)
  where last_catch and status <> 'cancelled';

create function public.apply_last_catch_placement_end() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  final_night date;
begin
  new.last_catch_previous_end := old.last_catch_previous_end;

  if new.date_removed is not null or new.lifecycle_stage not in ('scheduled', 'awaiting_arrival', 'in_barn_growing') then
    return new;
  end if;

  select lh.lh_date into final_night
    from public.livehaul_schedule lh
    where lh.placement_id = new.id and lh.last_catch and lh.status <> 'cancelled';

  if final_night is null then
    if old.last_catch_previous_end is not null and new.active_end is not distinct from old.active_end then
      new.active_end := nullif(old.last_catch_previous_end, 'infinity'::date);
    end if;
    new.last_catch_previous_end := null;
    return new;
  end if;

  if not isfinite(final_night) then
    raise exception 'Last Catch requires a calendar date.';
  end if;
  if final_night < new.active_start then
    raise exception 'Last Catch cannot be earlier than the placement start date.';
  end if;

  if exists (
    select 1 from public.livehaul_schedule lh
    where lh.placement_id = new.id and lh.status <> 'cancelled' and lh.lh_date > final_night
  ) then
    raise exception 'Last Catch must be the latest livehaul date. Move or cancel the later scheduled catch first.';
  end if;

  if old.last_catch_previous_end is null or new.active_end is distinct from old.active_end then
    new.last_catch_previous_end := coalesce(new.active_end, 'infinity'::date);
  end if;
  new.active_end := final_night + 1;
  return new;
end;
$$;

create function public.sync_last_catch_placement_end() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent public.placements%rowtype;
  target_placement uuid;
  affects_final_catch boolean;
begin
  if tg_op = 'DELETE' then
    target_placement := old.placement_id;
    affects_final_catch := old.last_catch and old.status <> 'cancelled';
    if not affects_final_catch then return null; end if;
  else
    target_placement := new.placement_id;
    affects_final_catch := new.last_catch and new.status <> 'cancelled';
    if tg_op = 'UPDATE' then
      if old.last_catch and old.status <> 'cancelled' then
        if old.placement_id <> new.placement_id then
          raise exception 'Clear Last Catch before moving this livehaul to another placement.';
        end if;
        affects_final_catch := true;
      end if;
      if old.placement_id = new.placement_id and old.lh_date = new.lh_date
        and old.flock_id = new.flock_id and old.farm_id = new.farm_id and old.barn_id = new.barn_id
        and old.last_catch = new.last_catch and (old.status = 'cancelled') = (new.status = 'cancelled') then
        return null;
      end if;
    end if;
  end if;

  -- Serialize changes for a single placement before reading its current catch dates.
  select p.* into parent from public.placements p where p.id = target_placement for no key update;
  if not found then
    if tg_op <> 'DELETE' and affects_final_catch then
      raise exception 'The placement for Last Catch could not be updated.';
    end if;
    return null;
  end if;

  if tg_op <> 'DELETE' and new.last_catch and new.status <> 'cancelled'
    and (new.farm_id, new.barn_id, new.flock_id) is distinct from (parent.farm_id, parent.barn_id, parent.flock_id) then
    raise exception 'Last Catch must use the farm, barn, and flock of the selected placement.';
  end if;

  if parent.date_removed is null and parent.lifecycle_stage in ('scheduled', 'awaiting_arrival', 'in_barn_growing')
    and (affects_final_catch or parent.last_catch_previous_end is not null) then
    update public.placements set active_end = parent.active_end where id = target_placement;
    if not found then raise exception 'The placement for Last Catch could not be updated.'; end if;
  end if;

  return null;
end;
$$;

revoke execute on function public.apply_last_catch_placement_end() from public, anon, authenticated;
revoke execute on function public.sync_last_catch_placement_end() from public, anon, authenticated;

create trigger trg_placements_apply_last_catch_end
before update of active_start, active_end on public.placements
for each row execute function public.apply_last_catch_placement_end();

create trigger trg_livehaul_sync_last_catch_end
after insert or delete or update of placement_id, flock_id, farm_id, barn_id, lh_date, last_catch, status
on public.livehaul_schedule for each row execute function public.sync_last_catch_placement_end();

notify pgrst, 'reload schema';
