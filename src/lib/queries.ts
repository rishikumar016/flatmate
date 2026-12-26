import { defaultShouldDehydrateQuery, keepPreviousData, MutationCache, mutationOptions, QueryCache, QueryClient, queryOptions, type QueryKey } from "@tanstack/react-query";
import { z } from "zod";
import * as api from "./api.ts";
import { placeSchema } from "./schemas.ts";
import { db, type Db } from "./supabase.ts";
import type { Chat, Message, Person, Room, User } from "./types.ts";

// What the pages ask for (queries) and what they can change (mutations).
// Everything about a person sits under their id, so invalidating [me] refreshes it all.

const key = {
  profile: (me: string) => [me, "profile"] as const,
  people: (me: string) => [me, "people"] as const,
  rooms: (me: string) => [me, "rooms"] as const,
  saved: (me: string) => [me, "saved"] as const,
  blocked: (me: string) => [me, "blocked"] as const,
  reported: (me: string) => [me, "reported"] as const,
  chats: (me: string) => [me, "chats"] as const,
};

/** Where each client reads from: the browser's connection, or the one for a single request on the server. */
const sources = new WeakMap<QueryClient, Db>();
const read = (client: QueryClient) => sources.get(client) ?? db();

/** `tell` shows a short message to the person. The server gives its own connection as `from`. */
export function newClient(tell: (message: string) => void, from?: Db) {
  const client = new QueryClient({
    // The first load has its own screen. After that, the last answer stays and a message appears.
    queryCache: new QueryCache({ onError: (e, query) => void (query.state.data !== undefined && !query.meta?.quiet && tell(api.words(e))) }),
    // Forms show their own errors, next to the button.
    mutationCache: new MutationCache({ onError: (e, _v, _r, mutation) => void (!mutation.meta?.quiet && tell(api.words(e))) }),
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        // "always": without internet, fail and say so instead of waiting silently.
        networkMode: "always",
        // The Supabase client already tries again by itself for a few seconds.
        retry: false,
      },
      mutations: { networkMode: "always" },
      // The server sends answers to the browser as they arrive, so it also passes on the ones still on their way.
      // Usernames are already inside the lists that need them.
      dehydrate: { shouldDehydrateQuery: (q) => (defaultShouldDehydrateQuery(q) || q.state.status === "pending") && q.queryKey[1] !== "people" },
      // If the server couldn't get an answer, the browser asks once itself.
      hydrate: { queries: { retry: 1, retryDelay: 0 } },
    },
  });
  if (from) sources.set(client, from);
  return client;
}

// Queries

export const profileQuery = (me: string) =>
  queryOptions({ queryKey: key.profile(me), queryFn: ({ client }) => api.getProfile(read(client), me) });

/** Usernames. Asked for together with each list that needs them, and shared when several load at once. */
const peopleQuery = (me: string) => queryOptions({ queryKey: key.people(me), queryFn: ({ client }) => api.getPeople(read(client)), staleTime: 0, meta: { quiet: true } });

export const roomsQuery = (me: string) =>
  queryOptions({
    queryKey: key.rooms(me),
    queryFn: ({ client, queryKey }) => {
      const before = client.getQueryState<Room[]>(queryKey);
      if (before?.data) api.keepPhotoLinks(before.data, before.dataUpdatedAt);
      return api.getRooms(read(client), client.fetchQuery(peopleQuery(me)));
    },
  });

export const savedQuery = (me: string) => queryOptions({ queryKey: key.saved(me), queryFn: ({ client }) => api.getSaved(read(client)) });

export const blockedQuery = (me: string) =>
  queryOptions({ queryKey: key.blocked(me), queryFn: ({ client }) => api.getBlocked(read(client), client.fetchQuery(peopleQuery(me))) });

export const reportedQuery = (me: string) => queryOptions({ queryKey: key.reported(me), queryFn: ({ client }) => api.getReported(read(client)) });

export const chatsQuery = (me: string) =>
  queryOptions({
    queryKey: key.chats(me),
    queryFn: ({ client }) => api.getChats(read(client), me, client.fetchQuery(peopleQuery(me))),
    // Backup for networks that block live messages.
    refetchInterval: () => (live ? false : 10_000),
    meta: { quiet: true },
  });

export const placesQuery = (text: string, areasOnly: boolean) =>
  queryOptions({
    queryKey: ["places", text.toLowerCase(), areasOnly],
    queryFn: async ({ signal }) => {
      const answer = await fetch(`/api/places?${new URLSearchParams({ q: text, ...(areasOnly && { kind: "area" }) })}`, { signal });
      if (!answer.ok) throw new Error(String(answer.status));
      return z.array(placeSchema).parse(await answer.json());
    },
    enabled: text.length >= 2,
    staleTime: Infinity,
    retry: 1,
    placeholderData: keepPreviousData,
    meta: { quiet: true },
  });

// Mutations

/** Shows the change at once, then saves it. If saving fails, puts the old answer back. */
function quickly<T, V>(queryKey: QueryKey, save: (v: V) => Promise<void>, change: (old: T, v: V) => T, refresh = queryKey) {
  return mutationOptions<void, Error, V, { before?: T }>({
    mutationKey: queryKey,
    mutationFn: save,
    onMutate: async (v, { client }) => {
      await client.cancelQueries({ queryKey });
      const before = client.getQueryData<T>(queryKey);
      if (before !== undefined) client.setQueryData<T>(queryKey, change(before, v));
      return { before };
    },
    onError: (_e, _v, result, { client }) => void client.setQueryData(queryKey, result?.before),
    // Skipped while another change to the same list is on its way, so that one doesn't flicker.
    onSettled: (_d, _e, _v, _r, { client }) => (client.isMutating({ mutationKey: queryKey }) === 1 ? client.invalidateQueries({ queryKey: refresh }) : undefined),
  });
}

export const saveRoomMutation = (me: string) =>
  quickly<string[], { id: string; on: boolean }>(key.saved(me), ({ id, on }) => api.saveRoom(id, on), (old, { id, on }) => (on ? [...old, id] : old.filter((x) => x !== id)));

/** Their rooms appear or disappear too, so everything is read again. */
export const blockMutation = (me: string) =>
  quickly<Person[], { person: Person; on: boolean }>(key.blocked(me), ({ person, on }) => api.block(person.id, on), (old, { person, on }) => (on ? [...old, person] : old.filter((b) => b.id !== person.id)), [me]);

export const reportMutation = (me: string) =>
  quickly<string[], { kind: "room_id" | "person"; id: string; on: boolean }>(key.reported(me), ({ kind, id, on }) => api.report(kind, id, on), (old, { id, on }) => (on ? [...old, id] : old.filter((x) => x !== id)));

export const fillMutation = (me: string) =>
  quickly<Room[], { id: string; filled: boolean }>(key.rooms(me), ({ id, filled }) => api.setFilled(id, filled), (old, { id, filled }) => old.map((r) => (r.id === id ? { ...r, filled } : r)));

export const createUserMutation = (me: string) =>
  mutationOptions({
    mutationFn: (user: User) => api.createUser(me, user),
    onSuccess: (_d, user, _r, { client }) => void client.setQueryData(key.profile(me), user),
    meta: { quiet: true },
  });

export const updateUserMutation = (me: string) =>
  mutationOptions({
    mutationFn: (change: api.ProfileChange) => api.updateUser(me, change),
    onSuccess: (_d, change, _r, { client }) => {
      client.setQueryData<User | null>(key.profile(me), (old) => old && { ...old, ...change });
      // The username is on their posts.
      void client.invalidateQueries({ queryKey: key.rooms(me) });
    },
    meta: { quiet: true },
  });

export const deleteAccountMutation = (me: string) => mutationOptions({ mutationFn: () => api.deleteAccount(me), meta: { quiet: true } });

export const savePostMutation = (me: string) =>
  mutationOptions({
    mutationFn: ({ post, old }: { post: api.Post; old?: Room }, { client }) =>
      api.savePost(me, client.getQueryData<User>(key.profile(me))?.username ?? "", post, old),
    onSuccess: (room, { old }, _r, { client }) => {
      client.setQueryData<Room[]>(key.rooms(me), (rooms) => rooms && (old ? rooms.map((r) => (r.id === room.id ? room : r)) : [room, ...rooms]));
    },
    meta: { quiet: true },
  });

export const deletePostMutation = (me: string) =>
  mutationOptions({
    mutationFn: api.deletePost,
    onSuccess: (_d, room, _r, { client }) => void client.setQueryData<Room[]>(key.rooms(me), (rooms) => rooms?.filter((r) => r.id !== room.id)),
    meta: { quiet: true },
  });

/** Waits for the new chat to arrive, so its page can open straight away. */
export const startChatMutation = (me: string) =>
  mutationOptions({
    mutationFn: ({ roomId, text }: { roomId: string; text: string }) => api.startChat(roomId, text),
    onSuccess: (_id, _v, _r, { client }) => client.invalidateQueries({ queryKey: key.chats(me) }),
    meta: { quiet: true },
  });

export const sendMessageMutation = (me: string) =>
  mutationOptions({
    mutationFn: ({ chatId, text }: { chatId: string; text: string }) => api.sendMessage(chatId, text),
    onSuccess: (row, { chatId }, _r, { client }) => void addMessage(client, me, chatId, api.toMessage(row, me)),
    meta: { quiet: true },
  });

export const markReadMutation = (me: string) =>
  mutationOptions({
    mutationFn: api.markRead,
    onMutate: (chatId, { client }) =>
      void client.setQueryData<Chat[]>(key.chats(me), (chats) => chats?.map((c) => (c.id === chatId ? { ...c, readAt: c.messages.at(-1)?.at ?? 0 } : c))),
    meta: { quiet: true },
  });

// Live messages

let live = false;

/** Returns false when the chat isn't known yet. */
function addMessage(client: QueryClient, me: string, chatId: string, message: Message) {
  const chats = client.getQueryData<Chat[]>(key.chats(me));
  if (!chats?.some((c) => c.id === chatId)) return false;
  client.setQueryData<Chat[]>(key.chats(me), chats.map((c) =>
    c.id !== chatId || c.messages.some((m) => m.id === message.id) ? c : { ...c, messages: [...c.messages, message].sort((a, b) => a.id - b.id) },
  ));
  return true;
}

/** Puts new messages into the chats as they arrive. Returns a function that stops. */
export function followMessages(client: QueryClient, me: string) {
  const refresh = () => void client.invalidateQueries({ queryKey: key.chats(me) });
  const channel = db()
    .channel(`messages-${me}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, ({ new: row }) => {
      const message = row as api.MessageRow;
      if (!addMessage(client, me, message.chat_id, api.toMessage(message, me))) refresh();
    })
    .subscribe((status) => {
      const now = status === "SUBSCRIBED";
      if (now === live) return;
      live = now;
      // Catch up on anything sent while the connection was down.
      refresh();
    });
  return () => {
    live = false;
    void db().removeChannel(channel);
  };
}

// Small helpers

export const unread = (c: Chat) => c.messages.filter((m) => m.from === "them" && m.at > c.readAt).length;
