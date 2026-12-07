create table public.club_admission_forms (
 owner_id uuid not null default auth.uid(), club_id text not null,
 token uuid not null default gen_random_uuid() unique,
 questions jsonb not null, auto_create boolean not null default false, active boolean not null default true,
 primary key(owner_id,club_id), foreign key(owner_id,club_id) references public.clubs(owner_id,id) on delete cascade
);
create table public.club_admission_submissions (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null, club_id text not null,
 personal jsonb not null, answers jsonb not null, questions jsonb not null,
 player_id bigint, submitted_at timestamptz not null default now(), reviewed_at timestamptz,
 foreign key(owner_id,club_id) references public.club_admission_forms(owner_id,club_id),
 foreign key(owner_id,club_id,player_id) references public.players(owner_id,club_id,id) on delete set null (player_id)
);
alter table public.club_admission_forms enable row level security;
alter table public.club_admission_submissions enable row level security;
revoke all on public.club_admission_forms,public.club_admission_submissions from anon,authenticated;
grant select,insert,update on public.club_admission_forms to authenticated;
grant select on public.club_admission_submissions to authenticated;
create policy admission_forms_owner on public.club_admission_forms for all to authenticated using(owner_id=auth.uid() and club_id=public.request_club_id()) with check(owner_id=auth.uid() and club_id=public.request_club_id());
create policy admission_submissions_owner on public.club_admission_submissions for select to authenticated using(owner_id=auth.uid() and club_id=public.request_club_id());
create function public.club_admission_public(p_token uuid) returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('club',c.name,'questions',f.questions) from public.club_admission_forms f join public.clubs c on c.owner_id=f.owner_id and c.id=f.club_id where f.token=p_token and f.active
$$;
create function public.club_admission_submit(p_token uuid,p_personal jsonb,p_answers jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare f public.club_admission_forms%rowtype; n text; d text; b date; pid bigint;
begin
 select * into f from public.club_admission_forms where token=p_token and active for update;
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
end $$;
create function public.club_admission_link(p_id uuid,p_player bigint default null) returns bigint language plpgsql security definer set search_path='' as $$
declare s public.club_admission_submissions%rowtype; pid bigint;
begin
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
end $$;
revoke all on function public.club_admission_public(uuid),public.club_admission_submit(uuid,jsonb,jsonb),public.club_admission_link(uuid,bigint) from public,anon,authenticated;
grant execute on function public.club_admission_public(uuid),public.club_admission_submit(uuid,jsonb,jsonb) to anon,authenticated;
grant execute on function public.club_admission_link(uuid,bigint) to authenticated;

create function public.club_admission_review(p_id uuid) returns void language sql security definer set search_path='' as $$
 update public.club_admission_submissions set reviewed_at=now() where id=p_id and owner_id=auth.uid() and club_id=public.request_club_id() and player_id is not null
$$;
revoke all on function public.club_admission_review(uuid) from public,anon,authenticated;
grant execute on function public.club_admission_review(uuid) to authenticated;
