-- Nazdeek update 2: areas, offices and metro stations across Delhi NCR.
-- Run this once, after schema.sql: paste the whole file into Supabase > SQL Editor and press Run.
-- Existing posts and accounts are kept.
begin;

-- Rooms: any area in Delhi NCR instead of a Gurgaon sector. Three decimals is about 100 metres,
-- and the point is the middle of the area, never the home.
alter table public.rooms drop constraint rooms_sector_check;
alter table public.rooms rename column sector to area;
alter table public.rooms
  add column city text not null default 'Gurgaon',
  add column lat numeric(6, 3),
  add column lng numeric(6, 3);

update public.rooms r set lat = s.lat, lng = s.lng
from (values
  ('Sector 27', 28.465, 77.084), ('Sector 28', 28.474, 77.083), ('Sector 29', 28.467, 77.067), ('Sector 30', 28.462, 77.057),
  ('Sector 31', 28.454, 77.050), ('Sector 38', 28.435, 77.040), ('Sector 39', 28.442, 77.050), ('Sector 40', 28.450, 77.058),
  ('Sector 41', 28.457, 77.065), ('Sector 43', 28.455, 77.086), ('Sector 44', 28.451, 77.074), ('Sector 45', 28.445, 77.066),
  ('Sector 46', 28.436, 77.058), ('Sector 47', 28.425, 77.048), ('Sector 50', 28.417, 77.061), ('Sector 52', 28.437, 77.080)
) as s (area, lat, lng)
where r.area = s.area;
update public.rooms set lat = 28.465, lng = 77.030 where lat is null;

alter table public.rooms
  alter column city drop default,
  alter column lat set not null,
  alter column lng set not null,
  add constraint rooms_area_check check (char_length(area) between 2 and 60 and area !~ '[0-9]{6,}'),
  add constraint rooms_city_check check (city ~ '^[A-Za-z ]{2,30}$'),
  add constraint rooms_point_check check (lat between 28 and 29 and lng between 76.7 and 77.8);

-- Travel: the place itself instead of a code from the old short list. Still private.
alter table public.travel
  add column name text not null default 'Unitech Cyber Park',
  add column city text not null default 'Gurgaon',
  add column kind text not null default 'work',
  add column lat numeric(7, 4) not null default 28.4431,
  add column lng numeric(7, 4) not null default 77.0561;

update public.travel t set name = p.name, kind = p.kind, lat = p.lat, lng = p.lng
from (values
  ('cybercity', 'DLF Cyber City', 'area', 28.4970, 77.0920), ('udyog', 'Udyog Vihar', 'area', 28.5020, 77.0820),
  ('mcc', 'Millennium City Centre Gurugram', 'metro', 28.4593, 77.0727), ('iffco', 'IFFCO Chowk', 'metro', 28.4723, 77.0724),
  ('mgroad', 'MG Road', 'metro', 28.4796, 77.0799), ('sikanderpur', 'Sikanderpur', 'metro', 28.4813, 77.0930),
  ('dronacharya', 'Guru Dronacharya', 'metro', 28.4820, 77.1023)
) as p (id, name, kind, lat, lng)
where t.place_id = p.id;

alter table public.travel drop column place_id;
alter table public.travel
  alter column name drop default,
  alter column city drop default,
  alter column kind drop default,
  alter column lat drop default,
  alter column lng drop default,
  add constraint travel_name_check check (char_length(name) between 2 and 60),
  add constraint travel_city_check check (char_length(city) <= 30),
  add constraint travel_kind_check check (kind in ('metro', 'area', 'work')),
  add constraint travel_point_check check (lat between 28 and 29 and lng between 76.7 and 77.8);

grant insert (city, lat, lng), update (city, lat, lng) on public.rooms to authenticated;
grant update (name, city, kind, lat, lng) on public.travel to authenticated;

-- Chat titles use the new area names.
create or replace function public.start_chat(room uuid, body text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  r public.rooms;
  chat uuid;
begin
  select * into r from public.rooms
  where id = room and section = private.my_section() and owner <> me and not private.blocked_with(owner);
  if not found then
    raise exception 'This room isn’t available.' using errcode = 'P0001';
  end if;

  select id into chat from public.chats where room_id = room and seeker = me;
  if chat is null then
    if r.filled then
      raise exception 'This room isn’t available.' using errcode = 'P0001';
    end if;
    if (select count(*) from public.chats
        where seeker = me and created_at > now() - interval '1 day') >= 20 then
      raise exception 'You can start 20 chats a day.' using errcode = 'P0001';
    end if;
    insert into public.chats (room_id, room_title, owner, seeker)
    values (room, r.room_kind || ' room, ' || r.area || case when r.area = r.city then '' else ', ' || r.city end, r.owner, me)
    on conflict (room_id, seeker) do update set room_title = excluded.room_title
    returning id into chat;
  end if;

  insert into public.messages (chat_id, sender, body) values (chat, me, start_chat.body);
  return chat;
end $$;

commit;

-- Tells the website's connection about the new columns straight away.
notify pgrst, 'reload schema';
