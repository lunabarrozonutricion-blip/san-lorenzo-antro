-- Draft: execute only after backing up production and validating the frontend + guest edge function.
-- All existing rows remain unchanged apart from a new scope column; legacy clients default to San Lorenzo.
begin;
create table public.clubs (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (id = 'san-lorenzo' or id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  name text not null check (length(trim(name)) between 1 and 100),
  category text not null default '' check (length(category) <= 120),
  created_at timestamptz not null default now(),
  primary key (owner_id,id)
);
alter table public.clubs enable row level security;
grant select,insert on public.clubs to authenticated;
grant select on public.clubs to service_role;
revoke all on public.clubs from anon;
create policy clubs_read on public.clubs for select to authenticated using (owner_id = (select auth.uid()));
create policy clubs_create on public.clubs for insert to authenticated with check (owner_id = (select auth.uid()) and id <> 'san-lorenzo');
-- Preserve the existing workspace for every current account.
insert into public.clubs(owner_id,id,name,category)
select id,'san-lorenzo','San Lorenzo','Primera División · Fútbol Femenino' from auth.users;

create function public.request_club_id() returns text language sql stable security invoker set search_path = '' as $$
  select case when coalesce(current_setting('request.headers',true),'') = '' then 'san-lorenzo'
    when coalesce((current_setting('request.headers',true)::jsonb ->> 'x-client-info'),'') like 'clubes:%'
    then substring(current_setting('request.headers',true)::jsonb ->> 'x-client-info' from 8)
    else 'san-lorenzo' end
$$;
revoke all on function public.request_club_id() from public;
grant execute on function public.request_club_id() to authenticated, anon, service_role;

do $$
declare t text;
begin
  foreach t in array array[
    'players','controls','weight_records','objective_periods','hydration_tests',
    'full_anthropometries','exchange_plans','long_term_anthropometry_goals',
    'player_fine_adjustments','annual_report_notes','player_nutrition_notes',
    'player_annual_targets','player_sum6_history','exchange_guide','annual_report_guest_access'
  ] loop
    execute format('alter table public.%I add column club_id text not null default ''san-lorenzo''',t);
    execute format('alter table public.%I alter column club_id set default public.request_club_id()',t);
    execute format('alter table public.%I add foreign key (owner_id,club_id) references public.clubs(owner_id,id)',t);
    execute format('create index on public.%I (owner_id,club_id)',t);
    -- Keep all existing owner policies. A restrictive policy adds club isolation rather than replacing them.
    if t <> 'exchange_guide' then
      execute format('create policy club_scope on public.%I as restrictive for all to authenticated using (club_id = (select public.request_club_id())) with check (club_id = (select public.request_club_id()))',t);
    end if;
  end loop;
end $$;
-- Legacy guide is intentionally public; new guides are private to the owner and current club.
create policy guide_club_scope on public.exchange_guide as restrictive for select to anon, authenticated using (
  club_id = (select public.request_club_id()) and (club_id = 'san-lorenzo' or owner_id = (select auth.uid()))
);
create policy guide_club_insert on public.exchange_guide as restrictive for insert to authenticated with check (club_id = (select public.request_club_id()));
create policy guide_club_update on public.exchange_guide as restrictive for update to authenticated using (club_id = (select public.request_club_id())) with check (club_id = (select public.request_club_id()));

alter table public.objective_periods drop constraint objective_periods_owner_id_key_key;
alter table public.objective_periods add unique(owner_id,club_id,key);
alter table public.annual_report_notes drop constraint annual_report_notes_pkey;
alter table public.annual_report_notes add primary key(owner_id,club_id,report_year);
alter table public.annual_report_guest_access drop constraint annual_report_guest_access_pkey;
alter table public.annual_report_guest_access add primary key(owner_id,club_id);

-- Cross-club player references must be impossible even if a caller knows a player ID.
alter table public.players add unique(owner_id,club_id,id);
do $$
declare t text;
begin
  foreach t in array array['controls','weight_records','full_anthropometries','exchange_plans','long_term_anthropometry_goals','player_fine_adjustments','player_nutrition_notes','player_annual_targets','player_sum6_history'] loop
    execute format('alter table public.%I add foreign key (owner_id,club_id,player_id) references public.players(owner_id,club_id,id) on delete cascade',t);
  end loop;
end $$;
alter table public.controls add unique(owner_id,club_id,id);
alter table public.full_anthropometries add foreign key(owner_id,club_id,linked_control_id) references public.controls(owner_id,club_id,id) on delete set null (linked_control_id);
-- Guest credentials are scoped by owner and club. Deploy the guest endpoint before enabling new clubs.
notify pgrst, 'reload schema';
commit;
