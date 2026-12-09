alter table public.clubs
  add column if not exists primary_color text check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  add column if not exists secondary_color text check (secondary_color ~ '^#[0-9a-fA-F]{6}$'),
  add column if not exists logo_data text check (length(logo_data) <= 250000 and logo_data ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$');
create policy clubs_update_branding on public.clubs for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
revoke update on public.clubs from authenticated;
grant update (primary_color, secondary_color, logo_data) on public.clubs to authenticated;
