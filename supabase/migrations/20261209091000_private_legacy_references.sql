create table public.club_private_legacy (
 owner_id uuid not null, club_id text not null, payload jsonb not null,
 primary key(owner_id,club_id), foreign key(owner_id,club_id) references public.clubs(owner_id,id)
);
alter table public.club_private_legacy enable row level security;
revoke all on public.club_private_legacy from public,anon,authenticated;
grant select on public.club_private_legacy to authenticated;
create policy private_legacy_read on public.club_private_legacy for select to authenticated using (owner_id=auth.uid() and club_id=public.request_club_id() and public.my_professional_allowed());
