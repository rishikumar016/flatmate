-- Nazdeek database: paste this whole file into Supabase > SQL Editor and press Run, once.
-- The privacy rules live here, so they hold even if someone skips the website.
begin;

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- 1. Tables

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,24}$' and username !~ '[0-9]{7,}'),
  section text not null check (section in ('women', 'men')),
  need text not null check (need in ('room', 'roommate')),
  tags text[] not null default '{}' check (tags <@ array[
    'Vegetarian', 'Eats everything', 'Non-smoker', 'No alcohol', 'Early sleeper', 'Night shift', 'Has a pet']),
  created_at timestamptz not null default now(),
  unique (id, section)
);
create unique index profiles_username on public.profiles (lower(username));

-- The office or metro a person travels to. Only that person can read it.
create table public.travel (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  place_id text not null check (place_id ~ '^[a-z]{2,30}$')
);

create function private.my_section() returns text
language sql stable security definer set search_path = ''
as $$ select section from public.profiles where id = (select auth.uid()) $$;

-- Every photo must sit in its owner's own folder.
create function private.own_photos(owner uuid, photos text[]) returns boolean
language sql immutable set search_path = ''
as $$ select coalesce(bool_and(p is not null and p like owner::text || '/%'), true) from unnest(photos) p $$;

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid(),
  section text not null default private.my_section(),
  sector text not null check (sector ~ '^Sector [0-9]{1,3}[A-Z]?$'),
  kind text not null check (kind in ('Flat', 'PG')),
  room_kind text not null check (room_kind in ('Private', 'Shared')),
  people int not null check (people between 2 and 6),
  rent int not null check (rent between 1 and 9999999),
  electricity int not null default 0 check (electricity between 0 and 9999999),
  help int not null default 0 check (help between 0 and 9999999),
  wifi int not null default 0 check (wifi between 0 and 9999999),
  other int not null default 0 check (other between 0 and 9999999),
  deposit int not null default 0 check (deposit between 0 and 9999999),
  free_from date not null,
  urgent boolean not null default false,
  prefs text[] not null default '{}' check (prefs <@ array[
    'Vegetarian', 'No smoking', 'No alcohol', 'No pets', 'Early sleeper', 'Works in an office', 'Student']),
  about text not null default '' check (char_length(about) <= 600),
  photos text[] not null default '{}' check (cardinality(photos) <= 5),
  filled boolean not null default false,
  created_at timestamptz not null default now(),
  check (private.own_photos(owner, photos)),
  -- A room is always in its owner's section.
  foreign key (owner, section) references public.profiles (id, section) on delete cascade
);
create index rooms_section on public.rooms (section, created_at desc) where not filled;
create index rooms_owner on public.rooms (owner);

create table public.saved_rooms (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  primary key (user_id, room_id)
);
create index saved_rooms_room on public.saved_rooms (room_id);

create table public.blocks (
  blocker uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index blocks_blocked on public.blocks (blocked);

create table public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  room_id uuid references public.rooms (id) on delete set null,
  person uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (reporter, room_id),
  unique (reporter, person)
);
create index reports_room on public.reports (room_id);
create index reports_person on public.reports (person);

-- A chat stays when its room is deleted, so nobody can wipe a conversation by removing the post.
create table public.chats (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.rooms (id) on delete set null,
  room_title text not null,
  owner uuid not null references public.profiles (id) on delete cascade,
  seeker uuid not null references public.profiles (id) on delete cascade,
  owner_read_at timestamptz not null default '-infinity',
  seeker_read_at timestamptz not null default '-infinity',
  created_at timestamptz not null default now(),
  unique (room_id, seeker),
  check (owner <> seeker)
);
create index chats_owner on public.chats (owner);
create index chats_seeker on public.chats (seeker);

create table public.messages (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.chats (id) on delete cascade,
  sender uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index messages_chat on public.messages (chat_id, id);
create index messages_sender on public.messages (sender, created_at);

-- 2. Questions the rules ask

create function private.blocked_with(other uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
    where (blocker = (select auth.uid()) and blocked = other)
       or (blocker = other and blocked = (select auth.uid()))
  )
$$;

create function private.in_chat(chat uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.chats
    where id = chat and (select auth.uid()) in (owner, seeker)
  )
$$;

create function private.can_write(chat uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.chats c
    where c.id = chat and (select auth.uid()) in (c.owner, c.seeker)
      and not private.blocked_with(case when c.owner = (select auth.uid()) then c.seeker else c.owner end)
  )
$$;

create function private.chatting_about(room uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.chats where room_id = room and seeker = (select auth.uid())) $$;

-- People can't be browsed. A profile shows only through a room, a chat or your own block list.
create function private.can_see_person(person uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select person = (select auth.uid())
    or exists (select 1 from public.chats
               where (owner = person and seeker = (select auth.uid()))
                  or (seeker = person and owner = (select auth.uid())))
    or exists (select 1 from public.blocks where blocker = (select auth.uid()) and blocked = person)
    or (exists (select 1 from public.rooms
                where owner = person and not filled and section = private.my_section())
        and not private.blocked_with(person))
$$;

create function private.my_photo_count() returns bigint
language sql stable security definer set search_path = ''
as $$
  select count(*) from storage.objects
  where bucket_id = 'room-photos' and name like (select auth.uid())::text || '/%'
$$;

-- 3. Limits against spam and brokers

create function private.limit_rooms() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.rooms where owner = new.owner) >= 5 then
    raise exception 'You can have 5 posts at most.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger limit_rooms before insert on public.rooms
  for each row execute function private.limit_rooms();

create function private.limit_messages() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.messages
      where sender = new.sender and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Too many messages. Wait a minute.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger limit_messages before insert on public.messages
  for each row execute function private.limit_messages();

-- 4. Actions the website calls

create function public.start_chat(room uuid, body text) returns uuid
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
    values (room, r.room_kind || ' room, ' || r.sector, r.owner, me)
    on conflict (room_id, seeker) do update set room_title = excluded.room_title
    returning id into chat;
  end if;

  insert into public.messages (chat_id, sender, body) values (chat, me, start_chat.body);
  return chat;
end $$;

create function public.mark_read(chat uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.chats set
    owner_read_at = case when owner = auth.uid() then now() else owner_read_at end,
    seeker_read_at = case when seeker = auth.uid() then now() else seeker_read_at end
  where id = chat and auth.uid() in (owner, seeker)
$$;

-- The website removes the person's photos first, then calls this.
create function public.delete_account() returns void
language sql security definer set search_path = ''
as $$ delete from auth.users where id = auth.uid() $$;

-- 5. Who may do what. Logged-out visitors get nothing.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema private from public;
revoke execute on function public.start_chat(uuid, text), public.mark_read(uuid), public.delete_account()
  from public, anon;
grant execute on function public.start_chat(uuid, text), public.mark_read(uuid), public.delete_account()
  to authenticated;
grant execute on function private.my_section(), private.own_photos(uuid, text[]), private.blocked_with(uuid),
  private.in_chat(uuid), private.can_write(uuid), private.chatting_about(uuid),
  private.can_see_person(uuid), private.my_photo_count() to authenticated;

grant select, insert (id, username, section, need, tags), update (username, need, tags)
  on public.profiles to authenticated;
grant select, insert, update (place_id) on public.travel to authenticated;
grant select, delete,
  insert (sector, kind, room_kind, people, rent, electricity, help, wifi, other, deposit,
          free_from, urgent, prefs, about, photos),
  update (sector, kind, room_kind, people, rent, electricity, help, wifi, other, deposit,
          free_from, urgent, prefs, about, photos, filled)
  on public.rooms to authenticated;
grant select, insert (room_id), delete on public.saved_rooms to authenticated;
grant select, insert (blocked), delete on public.blocks to authenticated;
grant select, insert (room_id, person), delete on public.reports to authenticated;
grant select on public.chats to authenticated;
grant select, insert (chat_id, body) on public.messages to authenticated;

alter table public.profiles enable row level security;
alter table public.travel enable row level security;
alter table public.rooms enable row level security;
alter table public.saved_rooms enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.chats enable row level security;
alter table public.messages enable row level security;

create policy "see people you deal with" on public.profiles for select to authenticated
  using (private.can_see_person(id));
create policy "create own profile" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
-- The section column has no update permission, so it stays locked after sign-up.
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "own travel place" on public.travel for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "see rooms in own section" on public.rooms for select to authenticated
  using (
    owner = (select auth.uid())
    or (section = (select private.my_section())
        and ((not filled and not private.blocked_with(owner)) or private.chatting_about(id)))
  );
create policy "post own room" on public.rooms for insert to authenticated
  with check (owner = (select auth.uid()));
create policy "edit own room" on public.rooms for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "delete own room" on public.rooms for delete to authenticated
  using (owner = (select auth.uid()));

create policy "see own saved" on public.saved_rooms for select to authenticated
  using (user_id = (select auth.uid()));
create policy "save a visible room" on public.saved_rooms for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.rooms r where r.id = room_id));
create policy "unsave" on public.saved_rooms for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "see own blocks" on public.blocks for select to authenticated
  using (blocker = (select auth.uid()));
create policy "block a visible person" on public.blocks for insert to authenticated
  with check (blocker = (select auth.uid()) and private.can_see_person(blocked));
create policy "unblock" on public.blocks for delete to authenticated
  using (blocker = (select auth.uid()));

create policy "see own reports" on public.reports for select to authenticated
  using (reporter = (select auth.uid()));
create policy "report what you can see" on public.reports for insert to authenticated
  with check (
    reporter = (select auth.uid())
    and num_nonnulls(room_id, person) = 1
    and (room_id is null or exists (select 1 from public.rooms r where r.id = room_id))
    and (person is null or private.can_see_person(person))
  );
create policy "undo own report" on public.reports for delete to authenticated
  using (reporter = (select auth.uid()));

create policy "see own chats" on public.chats for select to authenticated
  using ((select auth.uid()) in (owner, seeker));

create policy "read own chats" on public.messages for select to authenticated
  using (private.in_chat(chat_id));
create policy "write in own chats" on public.messages for insert to authenticated
  with check (sender = (select auth.uid()) and private.can_write(chat_id));

-- 6. Room photos: a private folder per person, 1 MB each

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('room-photos', 'room-photos', false, 1048576, array['image/jpeg']);

create policy "see photos of visible rooms" on storage.objects for select to authenticated
  using (
    bucket_id = 'room-photos'
    and ((storage.foldername(name))[1] = (select auth.uid())::text
         or exists (select 1 from public.rooms r where objects.name = any (r.photos)))
  );
create policy "add own photos" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'room-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.my_section() is not null
    and private.my_photo_count() < 40
  );
create policy "delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'room-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 7. Live chat
alter publication supabase_realtime add table public.messages;

commit;
