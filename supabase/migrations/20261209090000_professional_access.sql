-- Preserve the sole existing account as the founding administrator.
create table public.professional_access (
 user_id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default '', license text not null default '',
 status text not null default 'pending' check(status in ('pending','active','rejected','suspended')),
 is_superadmin boolean not null default false, expires_at timestamptz,
 paid_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.professional_access enable row level security;
revoke all on public.professional_access from public,anon,authenticated;
grant select on public.professional_access to service_role;
do $$ begin
 if (select count(*) from auth.users) <> 1 or (select count(distinct owner_id) from public.players) <> 1 or not exists(select 1 from auth.users u join public.players p on p.owner_id=u.id) then raise exception 'Founder identity requires explicit verification'; end if;
 insert into public.professional_access(user_id,full_name,status,is_superadmin) select id,'Luna Barrozo','active',true from auth.users;
end $$;
create function public.register_professional() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.professional_access(user_id,full_name,license) values(new.id,left(coalesce(new.raw_user_meta_data->>'full_name',''),150),left(coalesce(new.raw_user_meta_data->>'license',''),100));
 return new;
end $$;
revoke all on function public.register_professional() from public,anon,authenticated;
create trigger register_professional_after_signup after insert on auth.users for each row execute function public.register_professional();
create function public.professional_allowed(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.professional_access where user_id=p_user and status='active' and (is_superadmin or expires_at>now()))
$$;
revoke all on function public.professional_allowed(uuid) from public,anon,authenticated;
grant execute on function public.professional_allowed(uuid) to service_role;
create function public.my_professional_allowed() returns boolean language sql stable security definer set search_path='' as $$ select public.professional_allowed(auth.uid()) $$;
revoke all on function public.my_professional_allowed() from public,anon,authenticated;
grant execute on function public.my_professional_allowed() to authenticated;
create function public.my_professional_access() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('full_name',full_name,'status',case when status='active' and not public.professional_allowed(user_id) then 'expired' else status end,'is_superadmin',is_superadmin,'expires_at',expires_at) from public.professional_access where user_id=auth.uid()
$$;
revoke all on function public.my_professional_access() from public,anon,authenticated;
grant execute on function public.my_professional_access() to authenticated;
create function public.is_platform_admin() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.professional_access where user_id=auth.uid() and is_superadmin and status='active') $$;
revoke all on function public.is_platform_admin() from public,anon,authenticated;
grant execute on function public.is_platform_admin() to authenticated;
create function public.platform_professionals() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_platform_admin() then raise exception 'No autorizado'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('user_id',p.user_id,'full_name',p.full_name,'license',p.license,'email',u.email,'email_confirmed',u.email_confirmed_at is not null,'status',case when p.status='active' and not public.professional_allowed(p.user_id) then 'expired' else p.status end,'expires_at',p.expires_at,'paid_at',p.paid_at,'created_at',p.created_at,'club_count',(select count(*) from public.clubs c where c.owner_id=p.user_id)) order by p.created_at desc) from public.professional_access p join auth.users u on u.id=p.user_id where not p.is_superadmin),'[]'::jsonb);
end $$;
revoke all on function public.platform_professionals() from public,anon,authenticated;
grant execute on function public.platform_professionals() to authenticated;
create function public.platform_set_access(p_user uuid,p_status text,p_expires timestamptz default null,p_paid boolean default false) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_platform_admin() then raise exception 'No autorizado'; end if;
 if p_status not in ('active','rejected','suspended') or (p_status='active' and (p_expires is null or p_expires<=now())) then raise exception 'Estado o vencimiento inválido'; end if;
 update public.professional_access set status=p_status,expires_at=case when p_status='active' then p_expires else expires_at end,paid_at=case when p_paid then now() else paid_at end,updated_at=now() where user_id=p_user and not is_superadmin;
 if not found then raise exception 'Cuenta no disponible'; end if;
end $$;
revoke all on function public.platform_set_access(uuid,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.platform_set_access(uuid,text,timestamptz,boolean) to authenticated;
create policy professional_access_required on public.clubs as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.objective_periods as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.hydration_tests as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.full_anthropometries as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.exchange_plans as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.exchange_guide as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.annual_report_guest_access as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.players as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.controls as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.weight_records as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.long_term_anthropometry_goals as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.annual_report_notes as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.player_fine_adjustments as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.club_admission_forms as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.club_admission_submissions as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.player_nutrition_notes as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.player_annual_targets as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on public.player_sum6_history as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
create policy professional_access_required on storage.objects as restrictive for all to authenticated using ((select public.my_professional_allowed())) with check ((select public.my_professional_allowed()));
CREATE OR REPLACE FUNCTION public.club_admission_link(p_id uuid, p_player bigint DEFAULT NULL::bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.club_admission_submissions%rowtype; pid bigint;
begin
 if not public.my_professional_allowed() then raise exception 'Acceso no habilitado'; end if;
 select * into s from public.club_admission_submissions where id=p_id and owner_id=auth.uid() and club_id=public.request_club_id() for update;
 if not found then raise exception 'Admisión no disponible'; end if;
 if s.player_id is not null then return s.player_id; end if;
 if p_player is null then
   select player_id into pid from public.club_admission_submissions where owner_id=s.owner_id and club_id=s.club_id and personal->>'dni'=s.personal->>'dni' and player_id is not null limit 1;
   if pid is null then
    insert into public.players(owner_id,club_id,name,birth_date,position,phone,email) values(s.owner_id,s.club_id,s.personal->>'name',(s.personal->>'birth_date')::date,nullif(s.personal->>'position',''),nullif(s.personal->>'phone',''),nullif(s.personal->>'email','')) returning id into pid;
   end if;
 else
   select id into pid from public.players where id=p_player and owner_id=s.owner_id and club_id=s.club_id;
   if pid is null then raise exception 'Jugadora no disponible'; end if;
 end if;
 update public.club_admission_submissions set player_id=pid,reviewed_at=now() where id=s.id;
 return pid;
end $function$
;
CREATE OR REPLACE FUNCTION public.club_admission_public(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('club',c.name,'questions',f.questions) from public.club_admission_forms f join public.clubs c on c.owner_id=f.owner_id and c.id=f.club_id where f.token=p_token and f.active and public.professional_allowed(f.owner_id)
$function$
;
CREATE OR REPLACE FUNCTION public.club_admission_review(p_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 update public.club_admission_submissions set reviewed_at=now() where id=p_id and owner_id=auth.uid() and club_id=public.request_club_id() and player_id is not null and public.my_professional_allowed()
$function$
;
CREATE OR REPLACE FUNCTION public.club_admission_submit(p_token uuid, p_personal jsonb, p_answers jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare f public.club_admission_forms%rowtype; n text; d text; b date; pid bigint;
begin
 select * into f from public.club_admission_forms where token=p_token and active and public.professional_allowed(owner_id) for update;
 if not found then raise exception 'Formulario no disponible'; end if;
 n := trim(coalesce(p_personal->>'name','')); d := coalesce(p_personal->>'dni','');
 if length(n)<3 or length(n)>150 or d !~ '^[0-9]{7,9}$' or p_personal->>'consent' is distinct from 'true' or pg_column_size(p_personal)>4000 or pg_column_size(p_answers)>30000 or jsonb_typeof(p_answers)<>'object' then raise exception 'Datos inválidos'; end if;
 b := nullif(p_personal->>'birth_date','')::date;
 if b is null or b>current_date or b<date '1900-01-01' then raise exception 'Fecha inválida'; end if;
 if (select count(*) from public.club_admission_submissions where owner_id=f.owner_id and club_id=f.club_id and submitted_at>now()-interval '1 hour')>=100 then raise exception 'Demasiados envíos, intentá más tarde'; end if;
 if exists(select 1 from public.club_admission_submissions where owner_id=f.owner_id and club_id=f.club_id and personal->>'dni'=d and submitted_at>now()-interval '2 minutes') then return true; end if;
 if f.auto_create then
   if not exists(select 1 from public.club_admission_submissions where owner_id=f.owner_id and club_id=f.club_id and personal->>'dni'=d) and not exists(select 1 from public.players p where p.owner_id=f.owner_id and p.club_id=f.club_id and (lower(p.name)=lower(n) or p.birth_date=b or exists (select 1 from regexp_split_to_table(lower(n),' +') w where length(w)>2 and position(w in lower(p.name))>0))) then
     insert into public.players(owner_id,club_id,name,birth_date,position,phone,email) values(f.owner_id,f.club_id,n,b,nullif(p_personal->>'position',''),nullif(p_personal->>'phone',''),nullif(p_personal->>'email','')) returning id into pid;
   end if;
 end if;
 insert into public.club_admission_submissions(owner_id,club_id,personal,answers,questions,player_id) values(f.owner_id,f.club_id,p_personal,p_answers,f.questions,pid);
 return true;
end $function$
;

