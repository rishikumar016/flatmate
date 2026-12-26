import type { Room, Section } from "./types.ts";

// Made-up rooms, used only by the tests.

const gurgaon = (name: string, lat: number, lng: number) => ({ name, city: "Gurgaon", lat, lng });

type Sample = Omit<Room, "id" | "ownerId" | "section" | "photos" | "filled"> & { art: string };

const men: Sample[] = [
  {
    owner: "chai_and_code", art: "room1", area: gurgaon("Sector 39", 28.442, 77.05), kind: "Flat", roomKind: "Private", people: 2,
    rent: 24000, bills: { electricity: 1500, help: 1200, wifi: 500, other: 800 }, deposit: 24000, freeFrom: "2027-01-05", urgent: true,
    prefs: ["Vegetarian", "No smoking", "Works in an office"],
    about: "I work near Sector 39 and my flatmate is moving to Pune. Your room has a double bed, desk and its own bathroom. The kitchen and living room are shared. A maid comes every morning.",
  },
  {
    owner: "night_owl_38", art: "room4", area: gurgaon("Sector 38", 28.435, 77.04), kind: "PG", roomKind: "Shared", people: 2,
    rent: 18000, bills: { electricity: 1000, help: 600, wifi: 400, other: 0 }, deposit: 9000, freeFrom: "2027-01-01", urgent: true,
    prefs: ["Vegetarian", "No smoking", "No alcohol"],
    about: "One bed is free in my shared PG room. Breakfast and dinner are part of the rent. The PG closes its gate at 11 pm.",
  },
  {
    owner: "sunday_biryani", art: "room2", area: gurgaon("Sector 40", 28.45, 77.058), kind: "Flat", roomKind: "Private", people: 3,
    rent: 30000, bills: { electricity: 2400, help: 2100, wifi: 700, other: 800 }, deposit: 20000, freeFrom: "2027-01-10", urgent: false,
    prefs: ["No smoking"],
    about: "Three-bedroom flat with two friendly people who both work in IT. We cook on Sundays and you are welcome to join.",
  },
  {
    owner: "weekend_trekker", art: "room3", area: gurgaon("Sector 45", 28.445, 77.066), kind: "Flat", roomKind: "Private", people: 3,
    rent: 37500, bills: { electricity: 2500, help: 2000, wifi: 700, other: 800 }, deposit: 25000, freeFrom: "2027-01-15", urgent: false,
    prefs: [],
    about: "Bright room with a wardrobe and a balcony. We are out most weekends, so the flat is quiet.",
  },
  {
    owner: "metro_in_ten", art: "room5", area: gurgaon("Sector 44", 28.451, 77.074), kind: "Flat", roomKind: "Private", people: 2,
    rent: 34000, bills: { electricity: 2000, help: 1800, wifi: 600, other: 600 }, deposit: 34000, freeFrom: "2027-02-01", urgent: false,
    prefs: ["No smoking"],
    about: "Large room close to the metro. I travel to Delhi daily, so mornings are early and evenings are calm.",
  },
  {
    owner: "early_riser_46", art: "room6", area: gurgaon("Sector 46", 28.436, 77.058), kind: "PG", roomKind: "Shared", people: 3,
    rent: 27000, bills: { electricity: 2100, help: 1500, wifi: 900, other: 0 }, deposit: 9000, freeFrom: "2027-01-05", urgent: false,
    prefs: ["Vegetarian", "No smoking", "No alcohol"],
    about: "Clean PG with three beds in the room and home-style vegetarian food. A market is a short walk away.",
  },
];

const women: Sample[] = [
  {
    owner: "plants_and_books", art: "room5", area: gurgaon("Sector 40", 28.45, 77.058), kind: "Flat", roomKind: "Private", people: 2,
    rent: 28000, bills: { electricity: 1600, help: 1400, wifi: 600, other: 400 }, deposit: 28000, freeFrom: "2027-01-05", urgent: true,
    prefs: ["No smoking", "Works in an office"],
    about: "My flatmate is getting married, so her room is free. It has a big window and a wardrobe. The building has a guard and a lift.",
  },
  {
    owner: "filter_coffee_39", art: "room6", area: gurgaon("Sector 39", 28.442, 77.05), kind: "PG", roomKind: "Shared", people: 2,
    rent: 20000, bills: { electricity: 1200, help: 800, wifi: 400, other: 0 }, deposit: 10000, freeFrom: "2027-01-01", urgent: true,
    prefs: ["Vegetarian", "No smoking", "No alcohol"],
    about: "One bed is free in my women’s PG room. Breakfast and dinner are part of the rent. Laundry is twice a week.",
  },
  {
    owner: "early_yoga", art: "room3", area: gurgaon("Sector 44", 28.451, 77.074), kind: "Flat", roomKind: "Private", people: 3,
    rent: 39000, bills: { electricity: 2400, help: 2100, wifi: 700, other: 800 }, deposit: 26000, freeFrom: "2027-01-15", urgent: false,
    prefs: ["Early sleeper"],
    about: "We are two women working in design and finance. The flat is sunny, quiet after 10 pm and close to the metro.",
  },
  {
    owner: "dal_and_dance", art: "room2", area: gurgaon("Sector 45", 28.445, 77.066), kind: "Flat", roomKind: "Private", people: 2,
    rent: 30000, bills: { electricity: 1800, help: 1500, wifi: 700, other: 0 }, deposit: 30000, freeFrom: "2027-01-20", urgent: false,
    prefs: [],
    about: "Second bedroom with its own bathroom. I work from home twice a week and like to cook in the evening.",
  },
  {
    owner: "quiet_corner_38", art: "room4", area: gurgaon("Sector 38", 28.435, 77.04), kind: "PG", roomKind: "Shared", people: 2,
    rent: 17000, bills: { electricity: 900, help: 700, wifi: 400, other: 0 }, deposit: 8500, freeFrom: "2027-01-08", urgent: false,
    prefs: ["Vegetarian", "No smoking"],
    about: "Shared room with two single beds and a study table. Good for someone who starts work early.",
  },
  {
    owner: "mango_season", art: "room1", area: gurgaon("Sector 43", 28.455, 77.086), kind: "Flat", roomKind: "Private", people: 3,
    rent: 42000, bills: { electricity: 2700, help: 2400, wifi: 900, other: 600 }, deposit: 28000, freeFrom: "2027-02-01", urgent: false,
    prefs: ["No smoking", "No pets"],
    about: "Room with a desk in a three-bedroom flat. We split a cook, so dinner is ready by 8 pm on weekdays.",
  },
];

const build = (section: Section, list: Sample[]): Room[] =>
  list.map(({ art, ...room }, i) => ({
    ...room,
    ownerId: room.owner,
    id: `${section}-${i + 1}`,
    section,
    filled: false,
    photos: room.kind === "Flat" ? [`/art/${art}.svg`, "/art/living.svg", "/art/kitchen.svg"] : [`/art/${art}.svg`],
  }));

export const sampleRooms: Room[] = [...build("men", men), ...build("women", women)];
